import type { Prisma } from "@/lib/generated/prisma/client";
import { prisma } from "@/lib/db/prisma";
import { Errors } from "@/lib/errors";
import { can } from "@/lib/permissions/roles";
import type { Actor } from "@/services/company.service";

/**
 * İş verilerine erişim kuralları — tek kaynak.
 *
 * Liste, detay, güncelleme ve silme sorgularının hepsi bu fonksiyonlardaki
 * `where` koşullarını kullanır. Böylece "listede görünmeyen kayda ID ile
 * erişme" türünden açıklar oluşmaz. Hepsi `actor.companyId` ile sınırlıdır.
 *
 * Projeler:  ADMIN tüm şirket projelerini görür; diğerleri sahibi veya üyesi oldukları projeleri.
 * Görevler:  kendisine atanan, oluşturduğu, görebildiği projelerdeki görevler;
 *            ekip lideri yöneticiler ekip üyelerinin görevlerini de görür; ADMIN hepsini.
 * Toplantı:  düzenleyen, katılımcılar ve ADMIN.
 * İş kaydı:  yalnızca sahibi (Stage 3). Ekip raporları Aşama 4'te ayrıca yetkilendirilir.
 * Notlar:    PRIVATE yalnızca yazarına (ADMIN dahil kimse göremez); COMPANY tüm üyelere.
 */

type Db = Prisma.TransactionClient | typeof prisma;

export function visibleProjectWhere(actor: Actor): Prisma.ProjectWhereInput {
  const base = { companyId: actor.companyId, deletedAt: null };
  if (can(actor.role, "project:read-all")) return base;
  return { ...base, OR: [{ ownerId: actor.userId }, { members: { some: { userId: actor.userId } } }] };
}

/** Ekip lideri olduğu ekiplerdeki kullanıcılar (görev görünürlüğü için). */
export async function ledTeamUserIds(actor: Actor, db: Db = prisma): Promise<string[]> {
  if (!can(actor.role, "task:read-team")) return [];
  const teams = await db.teamMember.findMany({
    where: { memberId: actor.memberId, isLead: true, team: { companyId: actor.companyId, deletedAt: null } },
    select: { team: { select: { members: { select: { member: { select: { userId: true, status: true } } } } } } },
  });
  return [
    ...new Set(
      teams.flatMap((t) => t.team.members.filter((m) => m.member.status === "ACTIVE").map((m) => m.member.userId)),
    ),
  ];
}

export async function visibleTaskWhere(actor: Actor, db: Db = prisma): Promise<Prisma.TaskWhereInput> {
  const base = { companyId: actor.companyId, deletedAt: null };
  if (can(actor.role, "project:read-all")) return base;
  const teamUserIds = await ledTeamUserIds(actor, db);
  return {
    ...base,
    OR: [
      { assigneeId: actor.userId },
      { creatorId: actor.userId },
      { project: visibleProjectWhere(actor) },
      ...(teamUserIds.length ? [{ assigneeId: { in: teamUserIds } }] : []),
    ],
  };
}

/** Notlar: PRIVATE yalnızca yazarına (ADMIN dahil kimseye açılmaz), COMPANY tüm üyelere. */
export function readableNoteWhere(actor: Actor): Prisma.NoteWhereInput {
  return {
    companyId: actor.companyId,
    deletedAt: null,
    OR: [{ authorId: actor.userId }, { visibility: "COMPANY" }],
  };
}

export function visibleMeetingWhere(actor: Actor): Prisma.MeetingWhereInput {
  const base = { companyId: actor.companyId, deletedAt: null };
  if (can(actor.role, "project:read-all")) return base;
  return { ...base, OR: [{ organizerId: actor.userId }, { participants: { some: { userId: actor.userId } } }] };
}

/** Proje yönetimi (düzenleme, üye ekleme, silme): ADMIN, proje sahibi veya OWNER rolündeki üye. */
export async function canManageProject(actor: Actor, projectId: string, db: Db = prisma) {
  if (can(actor.role, "project:update-any")) return true;
  const count = await db.project.count({
    where: {
      id: projectId,
      companyId: actor.companyId,
      deletedAt: null,
      OR: [{ ownerId: actor.userId }, { members: { some: { userId: actor.userId, role: "OWNER" } } }],
    },
  });
  return count > 0;
}

/** Projenin aktöre görünür olduğunu doğrular; değilse NOT_FOUND (varlığını sızdırmamak için 403 değil). */
export async function assertVisibleProject(actor: Actor, projectId: string, db: Db = prisma) {
  const project = await db.project.findFirst({ where: { AND: [{ id: projectId }, visibleProjectWhere(actor)] }, select: { id: true } });
  if (!project) throw Errors.notFound("Proje");
}

/** Verilen kullanıcıların bu şirketin aktif üyesi olduğunu doğrular. */
export async function assertActiveMembers(companyId: string, userIds: string[], db: Db = prisma) {
  const unique = [...new Set(userIds)];
  if (unique.length === 0) return;
  const count = await db.companyMember.count({ where: { companyId, userId: { in: unique }, status: "ACTIVE" } });
  if (count !== unique.length) {
    throw Errors.validation("Seçilen kişilerden biri bu şirketin aktif üyesi değil.");
  }
}
