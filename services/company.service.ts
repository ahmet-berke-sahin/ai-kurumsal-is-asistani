import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@/lib/db/prisma";
import { assertNotDemoCompany, assertNotDemoUser } from "@/lib/demo/guard";
import { textSearch } from "@/lib/search";
import { writeAudit } from "@/lib/audit";
import { AppError, Errors } from "@/lib/errors";
import { can, outranksOrEquals, type Role } from "@/lib/permissions/roles";
import { slugify } from "@/lib/utils/slug";
import { notify } from "@/services/notification.service";
import type { CreateCompanyInput, UpdateCompanyInput, UpdateMemberInput } from "@/lib/validations/company";

/**
 * Şirket, üyelik ve davet iş mantığı.
 *
 * Bu servis Next.js'e bağımlı değildir: kimin işlem yaptığı (`Actor`) dışarıdan
 * verilir. Böylece API route'larından da, testlerden de aynı kod çalışır.
 */

export type Actor = {
  userId: string;
  companyId: string;
  memberId: string;
  role: Role;
};

export type RequestMeta = { ipAddress?: string | null; userAgent?: string | null };

const INVITATION_TTL_DAYS = 7;

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function assertCan(actor: Actor, permission: Parameters<typeof can>[1]) {
  if (!can(actor.role, permission)) throw Errors.forbidden();
}

async function uniqueSlug(name: string): Promise<string> {
  const base = slugify(name);
  for (let i = 0; i < 5; i++) {
    const candidate = i === 0 ? base : `${base}-${randomBytes(3).toString("hex")}`;
    const exists = await prisma.company.findUnique({ where: { slug: candidate }, select: { id: true } });
    if (!exists) return candidate;
  }
  return `${base}-${randomBytes(6).toString("hex")}`;
}

// ---------------------------------------------------------------------------
// Şirket
// ---------------------------------------------------------------------------

/** Yeni şirket oluşturur; oluşturan kullanıcı ADMIN olur. */
export async function createCompany(userId: string, input: CreateCompanyInput, meta: RequestMeta = {}) {
  await assertNotDemoUser(userId, "Demo hesabıyla yeni şirket oluşturulamaz.");
  const slug = await uniqueSlug(input.name);

  return prisma.$transaction(async (tx) => {
    const company = await tx.company.create({
      data: {
        name: input.name,
        description: input.description || null,
        slug,
        createdById: userId,
        members: { create: { userId, role: "ADMIN" } },
        aiBudget: { create: {} },
      },
      select: { id: true, name: true, slug: true },
    });

    await writeAudit(
      {
        companyId: company.id,
        actorId: userId,
        action: "company.create",
        entityType: "Company",
        entityId: company.id,
        metadata: { name: company.name },
        ...meta,
      },
      tx,
    );

    return company;
  });
}

/** Kullanıcının aktif üyeliklerini listeler (şirket değiştirici için). */
export async function listUserCompanies(userId: string) {
  const memberships = await prisma.companyMember.findMany({
    where: { userId, status: "ACTIVE", company: { deletedAt: null } },
    orderBy: { joinedAt: "asc" },
    select: {
      role: true,
      company: { select: { id: true, name: true, slug: true, logoUrl: true } },
    },
  });
  return memberships.map((m) => ({ ...m.company, role: m.role }));
}

/**
 * Oturumun aktif şirketini değiştirir.
 * Kullanıcının hedef şirkette ACTIVE üyeliği yoksa FORBIDDEN döner.
 */
export async function switchActiveCompany(userId: string, sessionId: string, companyId: string) {
  const membership = await prisma.companyMember.findFirst({
    where: { userId, companyId, status: "ACTIVE", company: { deletedAt: null } },
    select: { id: true },
  });
  if (!membership) throw Errors.forbidden("Bu şirkete erişiminiz yok.");

  await prisma.session.update({
    where: { id: sessionId, userId },
    data: { activeCompanyId: companyId },
  });
}

export async function getCompany(actor: Actor) {
  assertCan(actor, "company:read");
  const company = await prisma.company.findFirst({
    where: { id: actor.companyId, deletedAt: null },
    select: {
      id: true,
      name: true,
      slug: true,
      description: true,
      logoUrl: true,
      createdAt: true,
      _count: { select: { members: { where: { status: "ACTIVE" } } } },
    },
  });
  if (!company) throw Errors.notFound("Şirket");
  return company;
}

/** Şirket adı ve açıklaması (yalnızca ADMIN). */
export async function updateCompany(actor: Actor, input: UpdateCompanyInput, meta: RequestMeta = {}) {
  assertCan(actor, "company:update");
  await assertNotDemoCompany(actor.companyId, "Demo şirketinin adı ve açıklaması değiştirilemez.");
  const before = await prisma.company.findFirst({
    where: { id: actor.companyId, deletedAt: null },
    select: { name: true, description: true },
  });
  if (!before) throw Errors.notFound("Şirket");

  return prisma.$transaction(async (tx) => {
    const updated = await tx.company.update({
      where: { id: actor.companyId },
      data: { name: input.name, description: input.description },
      select: { id: true, name: true, description: true },
    });
    await writeAudit(
      {
        companyId: actor.companyId,
        actorId: actor.userId,
        action: "company.update",
        entityType: "Company",
        entityId: actor.companyId,
        metadata: { from: before, to: input },
        ...meta,
      },
      tx,
    );
    return updated;
  });
}

/** Şirket logosu; doğrulanmış küçük bir data URL olarak saklanır. null → logo kaldırılır. */
export async function setCompanyLogo(actor: Actor, dataUrl: string | null, meta: RequestMeta = {}) {
  assertCan(actor, "company:update");
  await assertNotDemoCompany(actor.companyId, "Demo şirketinin logosu değiştirilemez.");
  await prisma.$transaction(async (tx) => {
    const res = await tx.company.updateMany({ where: { id: actor.companyId, deletedAt: null }, data: { logoUrl: dataUrl } });
    if (res.count === 0) throw Errors.notFound("Şirket");
    await writeAudit(
      {
        companyId: actor.companyId,
        actorId: actor.userId,
        action: dataUrl ? "company.logo-update" : "company.logo-remove",
        entityType: "Company",
        entityId: actor.companyId,
        ...meta,
      },
      tx,
    );
  });
}

// ---------------------------------------------------------------------------
// Üyeler
// ---------------------------------------------------------------------------

export type MemberFilters = { q?: string; role?: Role; status?: "ACTIVE" | "DISABLED" };

export async function listMembers(actor: Actor, filters: MemberFilters = {}) {
  assertCan(actor, "member:read");
  const q = filters.q?.trim().slice(0, 100);
  return prisma.companyMember.findMany({
    where: {
      companyId: actor.companyId,
      ...(filters.role ? { role: filters.role } : {}),
      ...(filters.status ? { status: filters.status } : {}),
      ...(q ? { user: textSearch(["name", "email"], q) } : {}),
    },
    orderBy: [{ status: "asc" }, { joinedAt: "asc" }],
    select: {
      id: true,
      role: true,
      status: true,
      jobTitle: true,
      joinedAt: true,
      user: { select: { id: true, name: true, email: true, image: true, jobTitle: true } },
      teamMembers: {
        where: { team: { deletedAt: null } },
        orderBy: { team: { name: "asc" } },
        select: { isLead: true, team: { select: { id: true, name: true } } },
      },
    },
  });
}

/**
 * Üyenin rolünü, durumunu veya şirketteki unvanını günceller (yalnızca ADMIN).
 * Kurallar:
 *  - Kişi kendi rolünü/durumunu değiştiremez (kendi unvanını değiştirebilir).
 *  - Şirketteki son aktif ADMIN düşürülemez/devre dışı bırakılamaz.
 *  - Çalışan rolüne düşürülen kişinin ekip liderlikleri kaldırılır.
 *  - Başka şirketin üyesi asla bulunamaz (companyId filtresi).
 */
export async function updateMember(actor: Actor, memberId: string, input: UpdateMemberInput, meta: RequestMeta = {}) {
  if (input.role) assertCan(actor, "member:update-role");
  if (input.status) assertCan(actor, "member:disable");
  if (input.jobTitle !== undefined) assertCan(actor, "member:update-role");
  // Paylaşımlı demo hesaplarının rolü/durumu değişirse sonraki ziyaretçiler o rolü deneyemez.
  await assertNotDemoCompany(actor.companyId, "Demo çalışanlarının rolü, durumu ve unvanı değiştirilemez.");

  const target = await prisma.companyMember.findFirst({
    where: { id: memberId, companyId: actor.companyId },
    select: { id: true, userId: true, role: true, status: true, jobTitle: true },
  });
  if (!target) throw Errors.notFound("Üye");
  if (target.userId === actor.userId && (input.role || input.status)) {
    throw Errors.forbidden("Kendi rolünüzü veya durumunuzu değiştiremezsiniz.");
  }
  if (!outranksOrEquals(actor.role, target.role)) throw Errors.forbidden();

  const losesAdmin =
    target.role === "ADMIN" &&
    target.status === "ACTIVE" &&
    ((input.role && input.role !== "ADMIN") || input.status === "DISABLED");

  return prisma.$transaction(async (tx) => {
    if (losesAdmin) {
      const activeAdmins = await tx.companyMember.count({
        where: { companyId: actor.companyId, role: "ADMIN", status: "ACTIVE" },
      });
      if (activeAdmins <= 1) throw Errors.conflict("Şirkette en az bir aktif yönetici bulunmalıdır.");
    }

    const updated = await tx.companyMember.update({
      where: { id: target.id },
      data: {
        role: input.role,
        status: input.status,
        jobTitle: input.jobTitle,
        disabledAt: input.status === "DISABLED" ? new Date() : input.status === "ACTIVE" ? null : undefined,
      },
      select: { id: true, role: true, status: true, jobTitle: true },
    });

    // Ekip liderliği yalnızca yönetici rollerinde anlamlıdır (bkz. access.ts → ledTeamUserIds).
    if (input.role === "EMPLOYEE") {
      await tx.teamMember.updateMany({ where: { memberId: target.id, isLead: true }, data: { isLead: false } });
    }

    // Devre dışı bırakılan kullanıcının bu şirketteki aktif oturum bağlamını temizle.
    if (input.status === "DISABLED") {
      await tx.session.updateMany({
        where: { userId: target.userId, activeCompanyId: actor.companyId },
        data: { activeCompanyId: null },
      });
    }

    const action =
      input.status === "DISABLED"
        ? "member.disable"
        : input.status === "ACTIVE"
          ? "member.enable"
          : input.role
            ? "member.role-change"
            : "member.job-title";
    await writeAudit(
      {
        companyId: actor.companyId,
        actorId: actor.userId,
        action,
        entityType: "CompanyMember",
        entityId: target.id,
        metadata: { from: { role: target.role, status: target.status, jobTitle: target.jobTitle }, to: input },
        ...meta,
      },
      tx,
    );

    return updated;
  });
}

// ---------------------------------------------------------------------------
// Davetler
// ---------------------------------------------------------------------------

/**
 * Davet oluşturur. Ham token YALNIZCA bu fonksiyonun dönüşünde bulunur;
 * veritabanına SHA-256 hash'i yazılır. Böylece veritabanı sızsa bile
 * davet bağlantıları kullanılamaz.
 */
export async function createInvitation(
  actor: Actor,
  input: { email: string; role: Role },
  meta: RequestMeta = {},
) {
  assertCan(actor, "member:invite");
  if (!outranksOrEquals(actor.role, input.role)) throw Errors.forbidden();
  // Demoda yeni kayıt kapalıdır: davet kabul edilemez, ayrıca ziyaretçi gerçek e-posta adresi girmemeli.
  await assertNotDemoCompany(actor.companyId, "Demo şirketine davet oluşturulamaz (demoda yeni kayıt kapalıdır).");

  const email = input.email.toLowerCase();

  const existingMember = await prisma.companyMember.findFirst({
    where: { companyId: actor.companyId, user: { email } },
    select: { id: true },
  });
  if (existingMember) throw Errors.conflict("Bu e-posta adresine sahip kullanıcı zaten şirket üyesi.");

  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + INVITATION_TTL_DAYS * 24 * 60 * 60 * 1000);

  const invitation = await prisma.$transaction(async (tx) => {
    // Aynı e-postaya bekleyen eski davetleri geçersiz kıl.
    await tx.invitation.updateMany({
      where: { companyId: actor.companyId, email, status: "PENDING" },
      data: { status: "REVOKED" },
    });

    const created = await tx.invitation.create({
      data: {
        companyId: actor.companyId,
        email,
        role: input.role,
        tokenHash: hashToken(token),
        expiresAt,
        invitedById: actor.userId,
      },
      select: { id: true, email: true, role: true, expiresAt: true, createdAt: true, status: true },
    });

    await writeAudit(
      {
        companyId: actor.companyId,
        actorId: actor.userId,
        action: "invitation.create",
        entityType: "Invitation",
        entityId: created.id,
        metadata: { email, role: input.role },
        ...meta,
      },
      tx,
    );

    // Kullanıcı zaten kayıtlıysa uygulama içi bildirim gönder.
    const invitedUser = await tx.user.findUnique({ where: { email }, select: { id: true } });
    if (invitedUser) {
      const company = await tx.company.findUnique({ where: { id: actor.companyId }, select: { name: true } });
      await notify(
        {
          userId: invitedUser.id,
          type: "COMPANY_INVITATION",
          title: "Yeni şirket daveti",
          body: `${company?.name ?? "Bir şirket"} sizi ekibine davet etti.`,
          // Ham token burada SAKLANMAZ; kullanıcı davetleri başlangıç ekranında görür.
          link: "/baslangic",
        },
        tx,
      );
    }

    return created;
  });

  return { invitation, token };
}

export async function listInvitations(actor: Actor) {
  assertCan(actor, "member:invite");
  return prisma.invitation.findMany({
    where: { companyId: actor.companyId, status: "PENDING", expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      email: true,
      role: true,
      expiresAt: true,
      createdAt: true,
      invitedBy: { select: { name: true } },
    },
  });
}

export async function revokeInvitation(actor: Actor, invitationId: string, meta: RequestMeta = {}) {
  assertCan(actor, "member:invite");
  const result = await prisma.invitation.updateMany({
    where: { id: invitationId, companyId: actor.companyId, status: "PENDING" },
    data: { status: "REVOKED" },
  });
  if (result.count === 0) throw Errors.notFound("Davet");
  await writeAudit({
    companyId: actor.companyId,
    actorId: actor.userId,
    action: "invitation.revoke",
    entityType: "Invitation",
    entityId: invitationId,
    ...meta,
  });
}

type InvitationLookup = { token: string } | { id: string };

async function findValidInvitation(lookup: InvitationLookup) {
  const invitation = await prisma.invitation.findUnique({
    where: "token" in lookup ? { tokenHash: hashToken(lookup.token) } : { id: lookup.id },
    select: {
      id: true,
      email: true,
      role: true,
      status: true,
      expiresAt: true,
      companyId: true,
      company: { select: { name: true, deletedAt: true } },
      invitedBy: { select: { name: true } },
    },
  });
  if (!invitation || invitation.company.deletedAt) throw Errors.notFound("Davet");
  if (invitation.status !== "PENDING") {
    throw new AppError("CONFLICT", "Bu davet artık geçerli değil.");
  }
  if (invitation.expiresAt < new Date()) {
    throw new AppError("CONFLICT", "Bu davetin süresi dolmuş.");
  }
  return invitation;
}

/** Davet bağlantısı açıldığında gösterilecek özet (kimlik doğrulaması gerektirmez). */
export async function getInvitationPreview(token: string) {
  const invitation = await findValidInvitation({ token });
  return {
    companyName: invitation.company.name,
    role: invitation.role,
    email: maskEmail(invitation.email),
    invitedBy: invitation.invitedBy?.name ?? null,
    expiresAt: invitation.expiresAt,
  };
}

/** Kullanıcının e-posta adresine gönderilmiş, bekleyen davetler. */
export async function listMyInvitations(user: { email: string }) {
  const invitations = await prisma.invitation.findMany({
    where: {
      email: user.email.toLowerCase(),
      status: "PENDING",
      expiresAt: { gt: new Date() },
      company: { deletedAt: null },
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      role: true,
      expiresAt: true,
      company: { select: { name: true } },
      invitedBy: { select: { name: true } },
    },
  });
  return invitations.map((i) => ({
    id: i.id,
    role: i.role,
    expiresAt: i.expiresAt,
    companyName: i.company.name,
    invitedBy: i.invitedBy?.name ?? null,
  }));
}

/**
 * Daveti kabul eder (bağlantıdaki token veya davet kimliği ile).
 * Güvenlik: davet yalnızca gönderildiği e-posta adresine sahip hesap tarafından kabul edilebilir.
 */
export async function acceptInvitation(
  user: { id: string; email: string },
  lookup: InvitationLookup,
  meta: RequestMeta = {},
) {
  const invitation = await findValidInvitation(lookup);

  if (invitation.email.toLowerCase() !== user.email.toLowerCase()) {
    throw Errors.forbidden("Bu davet farklı bir e-posta adresine gönderilmiş.");
  }

  const existing = await prisma.companyMember.findUnique({
    where: { companyId_userId: { companyId: invitation.companyId, userId: user.id } },
    select: { status: true },
  });
  if (existing?.status === "ACTIVE") throw Errors.conflict("Zaten bu şirketin üyesisiniz.");
  if (existing?.status === "DISABLED") {
    throw Errors.forbidden("Bu şirketteki hesabınız devre dışı bırakılmış. Yöneticinizle iletişime geçin.");
  }

  await prisma.$transaction(async (tx) => {
    // Eşzamanlı iki kabul isteğine karşı durum koşullu güncelleme.
    const claimed = await tx.invitation.updateMany({
      where: { id: invitation.id, status: "PENDING" },
      data: { status: "ACCEPTED", acceptedById: user.id, acceptedAt: new Date() },
    });
    if (claimed.count === 0) throw new AppError("CONFLICT", "Bu davet artık geçerli değil.");

    await tx.companyMember.create({
      data: { companyId: invitation.companyId, userId: user.id, role: invitation.role },
    });

    await writeAudit(
      {
        companyId: invitation.companyId,
        actorId: user.id,
        action: "invitation.accept",
        entityType: "Invitation",
        entityId: invitation.id,
        metadata: { role: invitation.role },
        ...meta,
      },
      tx,
    );
  });

  return { companyId: invitation.companyId, companyName: invitation.company.name };
}

function maskEmail(email: string) {
  const [local, domain] = email.split("@");
  if (!domain) return "***";
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}${"*".repeat(Math.max(1, local.length - visible.length))}@${domain}`;
}
