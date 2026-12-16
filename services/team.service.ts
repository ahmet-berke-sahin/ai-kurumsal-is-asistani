import { prisma } from "@/lib/db/prisma";
import { writeAudit } from "@/lib/audit";
import { Errors } from "@/lib/errors";
import type { Prisma } from "@/lib/generated/prisma/client";
import { can, type Role } from "@/lib/permissions/roles";
import { addDays } from "@/lib/utils/dates";
import type { AddTeamMemberInput, CreateTeamInput, UpdateTeamInput } from "@/lib/validations/company";
import { visibleTaskWhere } from "@/services/access";
import type { Actor, RequestMeta } from "@/services/company.service";

/**
 * Ekipler.
 *
 * - ADMIN (`team:manage`) tüm ekipleri görür ve yönetir.
 * - MANAGER (`task:read-team`) yalnızca LİDERİ olduğu ekipleri görür (salt okunur).
 * - Ekip lideri yalnızca MANAGER veya ADMIN rolündeki biri olabilir: ekip üyelerinin
 *   görevlerini görme yetkisi (`task:read-team`) bu rollerdedir (bkz. access.ts).
 * - Ekip silindiğinde projeler silinmez; yalnızca ekip bağlantıları kaldırılır.
 */

const LEAD_ROLES: Role[] = ["MANAGER", "ADMIN"];

function assertManage(actor: Actor) {
  if (!can(actor.role, "team:manage")) throw Errors.forbidden();
}

const teamSelect = {
  id: true,
  name: true,
  description: true,
  createdAt: true,
  _count: { select: { projects: { where: { deletedAt: null } } } },
  members: {
    orderBy: [{ isLead: "desc" }, { addedAt: "asc" }],
    select: {
      isLead: true,
      member: {
        select: {
          id: true,
          role: true,
          status: true,
          jobTitle: true,
          user: { select: { id: true, name: true, email: true, image: true } },
        },
      },
    },
  },
} satisfies Prisma.TeamSelect;

export type TeamWithMembers = Prisma.TeamGetPayload<{ select: typeof teamSelect }>;

/** Aktörün görebildiği ekipler. */
function visibleTeamWhere(actor: Actor): Prisma.TeamWhereInput {
  const base = { companyId: actor.companyId, deletedAt: null };
  if (can(actor.role, "team:manage")) return base;
  return { ...base, members: { some: { memberId: actor.memberId, isLead: true } } };
}

export async function listTeams(actor: Actor) {
  if (!can(actor.role, "team:manage") && !can(actor.role, "task:read-team")) throw Errors.forbidden();
  return prisma.team.findMany({ where: visibleTeamWhere(actor), orderBy: { name: "asc" }, select: teamSelect });
}

/** Ekip seçimi için kısa liste (rapor formu, proje formu). */
export async function listTeamOptions(actor: Actor) {
  if (!can(actor.role, "team:manage") && !can(actor.role, "task:read-team")) return [];
  return prisma.team.findMany({ where: visibleTeamWhere(actor), orderBy: { name: "asc" }, select: { id: true, name: true } });
}

/** Ekibe eklenebilecek aktif çalışanlar (yalnızca ADMIN). */
export async function teamCandidates(actor: Actor) {
  assertManage(actor);
  return prisma.companyMember.findMany({
    where: { companyId: actor.companyId, status: "ACTIVE" },
    orderBy: { user: { name: "asc" } },
    select: { id: true, role: true, user: { select: { name: true } } },
  });
}

export type MemberWorkload = { userId: string; openTasks: number; overdueTasks: number; completedLast7Days: number };

/**
 * Ekip üyelerinin görev yükü. Görevler aktörün görebildiği görevlerle sınırlıdır
 * (`visibleTaskWhere`); iş kayıtları ve notlar burada KULLANILMAZ.
 */
export async function teamWorkload(actor: Actor, userIds: string[], now = new Date()): Promise<Map<string, MemberWorkload>> {
  const result = new Map<string, MemberWorkload>();
  const unique = [...new Set(userIds)];
  if (unique.length === 0) return result;
  const visible = await visibleTaskWhere(actor);
  const scope: Prisma.TaskWhereInput = { AND: [visible, { assigneeId: { in: unique } }] };

  const [open, overdue, done] = await Promise.all([
    prisma.task.groupBy({ by: ["assigneeId"], where: { AND: [scope, { status: { not: "DONE" } }] }, _count: { _all: true } }),
    prisma.task.groupBy({
      by: ["assigneeId"],
      where: { AND: [scope, { status: { not: "DONE" }, dueDate: { lt: now } }] },
      _count: { _all: true },
    }),
    prisma.task.groupBy({
      by: ["assigneeId"],
      where: { AND: [scope, { status: "DONE", completedAt: { gte: addDays(now, -7) } }] },
      _count: { _all: true },
    }),
  ]);
  for (const id of unique) result.set(id, { userId: id, openTasks: 0, overdueTasks: 0, completedLast7Days: 0 });
  for (const g of open) if (g.assigneeId) result.get(g.assigneeId)!.openTasks = g._count._all;
  for (const g of overdue) if (g.assigneeId) result.get(g.assigneeId)!.overdueTasks = g._count._all;
  for (const g of done) if (g.assigneeId) result.get(g.assigneeId)!.completedLast7Days = g._count._all;
  return result;
}

/**
 * Ekip adı şirket içinde benzersizdir; karşılaştırma Türkçe kurallarla, büyük/küçük harf duyarsız yapılır.
 * Veritabanının `insensitive` modu yerel ayara bağlıdır ve Türkçe harfleri (Ü/ü, İ/i) her ortamda
 * eşleştirmez; şirket başına ekip sayısı az olduğundan karşılaştırma uygulamada yapılır.
 */
async function assertUniqueName(actor: Actor, name: string, exceptId?: string) {
  const key = name.trim().toLocaleLowerCase("tr-TR");
  const teams = await prisma.team.findMany({
    where: { companyId: actor.companyId, ...(exceptId ? { id: { not: exceptId } } : {}) },
    select: { name: true },
  });
  if (teams.some((t) => t.name.toLocaleLowerCase("tr-TR") === key)) throw Errors.conflict("Bu adla bir ekip zaten var.");
}

async function findTeam(actor: Actor, teamId: string) {
  const team = await prisma.team.findFirst({
    where: { id: teamId, companyId: actor.companyId, deletedAt: null },
    select: { id: true, name: true, description: true },
  });
  if (!team) throw Errors.notFound("Ekip");
  return team;
}

export async function createTeam(actor: Actor, input: CreateTeamInput, meta: RequestMeta = {}) {
  assertManage(actor);
  await assertUniqueName(actor, input.name);
  return prisma.$transaction(async (tx) => {
    const team = await tx.team.create({
      data: { companyId: actor.companyId, name: input.name, description: input.description ?? null },
      select: { id: true, name: true },
    });
    await writeAudit(
      { companyId: actor.companyId, actorId: actor.userId, action: "team.create", entityType: "Team", entityId: team.id, metadata: { name: team.name }, ...meta },
      tx,
    );
    return team;
  });
}

export async function updateTeam(actor: Actor, teamId: string, input: UpdateTeamInput, meta: RequestMeta = {}) {
  assertManage(actor);
  const before = await findTeam(actor, teamId);
  if (input.name) await assertUniqueName(actor, input.name, teamId);
  return prisma.$transaction(async (tx) => {
    const team = await tx.team.update({
      where: { id: before.id },
      data: { name: input.name, description: input.description },
      select: { id: true, name: true, description: true },
    });
    await writeAudit(
      {
        companyId: actor.companyId,
        actorId: actor.userId,
        action: "team.update",
        entityType: "Team",
        entityId: team.id,
        metadata: { from: { name: before.name, description: before.description }, to: input },
        ...meta,
      },
      tx,
    );
    return team;
  });
}

/**
 * Ekibi siler. Ekibin kendisinde tarihçe tutulmadığı için kalıcı silinir; projeler
 * korunur ve yalnızca ekip bağlantıları kaldırılır. İşlem denetim kaydına yazılır.
 */
export async function deleteTeam(actor: Actor, teamId: string, meta: RequestMeta = {}) {
  assertManage(actor);
  const team = await findTeam(actor, teamId);
  await prisma.$transaction(async (tx) => {
    const unlinked = await tx.project.updateMany({ where: { companyId: actor.companyId, teamId: team.id }, data: { teamId: null } });
    await tx.team.delete({ where: { id: team.id } });
    await writeAudit(
      {
        companyId: actor.companyId,
        actorId: actor.userId,
        action: "team.delete",
        entityType: "Team",
        entityId: team.id,
        metadata: { name: team.name, unlinkedProjects: unlinked.count },
        ...meta,
      },
      tx,
    );
  });
}

async function findCompanyMember(actor: Actor, memberId: string) {
  const member = await prisma.companyMember.findFirst({
    where: { id: memberId, companyId: actor.companyId },
    select: { id: true, role: true, status: true, user: { select: { name: true } } },
  });
  if (!member) throw Errors.notFound("Çalışan");
  return member;
}

function assertCanLead(role: Role) {
  if (!LEAD_ROLES.includes(role)) {
    throw Errors.validation("Ekip lideri yalnızca Ekip Yöneticisi veya Yönetici rolündeki biri olabilir.");
  }
}

export async function addTeamMember(actor: Actor, teamId: string, input: AddTeamMemberInput, meta: RequestMeta = {}) {
  assertManage(actor);
  const team = await findTeam(actor, teamId);
  const member = await findCompanyMember(actor, input.memberId);
  if (member.status !== "ACTIVE") throw Errors.validation("Devre dışı bırakılmış bir çalışan ekibe eklenemez.");
  if (input.isLead) assertCanLead(member.role);

  const exists = await prisma.teamMember.findUnique({ where: { teamId_memberId: { teamId: team.id, memberId: member.id } }, select: { id: true } });
  if (exists) throw Errors.conflict("Bu çalışan zaten ekipte.");

  await prisma.$transaction(async (tx) => {
    await tx.teamMember.create({ data: { teamId: team.id, memberId: member.id, isLead: input.isLead } });
    await writeAudit(
      {
        companyId: actor.companyId,
        actorId: actor.userId,
        action: "team.member-add",
        entityType: "Team",
        entityId: team.id,
        metadata: { team: team.name, member: member.user.name, memberId: member.id, isLead: input.isLead },
        ...meta,
      },
      tx,
    );
  });
}

export async function setTeamLead(actor: Actor, teamId: string, memberId: string, isLead: boolean, meta: RequestMeta = {}) {
  assertManage(actor);
  const team = await findTeam(actor, teamId);
  const member = await findCompanyMember(actor, memberId);
  if (isLead) assertCanLead(member.role);

  await prisma.$transaction(async (tx) => {
    const res = await tx.teamMember.updateMany({ where: { teamId: team.id, memberId: member.id }, data: { isLead } });
    if (res.count === 0) throw Errors.notFound("Ekip üyesi");
    await writeAudit(
      {
        companyId: actor.companyId,
        actorId: actor.userId,
        action: isLead ? "team.lead-set" : "team.lead-unset",
        entityType: "Team",
        entityId: team.id,
        metadata: { team: team.name, member: member.user.name, memberId: member.id },
        ...meta,
      },
      tx,
    );
  });
}

export async function removeTeamMember(actor: Actor, teamId: string, memberId: string, meta: RequestMeta = {}) {
  assertManage(actor);
  const team = await findTeam(actor, teamId);
  const member = await findCompanyMember(actor, memberId);
  await prisma.$transaction(async (tx) => {
    const res = await tx.teamMember.deleteMany({ where: { teamId: team.id, memberId: member.id } });
    if (res.count === 0) throw Errors.notFound("Ekip üyesi");
    await writeAudit(
      {
        companyId: actor.companyId,
        actorId: actor.userId,
        action: "team.member-remove",
        entityType: "Team",
        entityId: team.id,
        metadata: { team: team.name, member: member.user.name, memberId: member.id },
        ...meta,
      },
      tx,
    );
  });
}
