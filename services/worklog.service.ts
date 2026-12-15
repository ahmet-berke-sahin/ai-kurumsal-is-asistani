import type { Prisma } from "@/lib/generated/prisma/client";
import { prisma } from "@/lib/db/prisma";
import { logActivity } from "@/lib/activity";
import { Errors } from "@/lib/errors";
import { dateOnlyFromInput } from "@/lib/utils/dates";
import type { WorkLogInput, WorkLogListQuery, WorkLogUpdateInput } from "@/lib/validations/work";
import { assertVisibleProject } from "@/services/access";
import type { Actor } from "@/services/company.service";

/**
 * İş kayıtları kişiseldir: her kullanıcı yalnızca kendi kayıtlarını görür ve düzenler.
 * Ham metin (content) her zaman saklanır; Aşama 4'teki AI analizi bunun üzerine eklenir.
 */

export const workLogSelect = {
  id: true,
  title: true,
  content: true,
  summary: true,
  category: true,
  priority: true,
  workDate: true,
  completedItems: true,
  pendingItems: true,
  createdAt: true,
  updatedAt: true,
  project: { select: { id: true, name: true } },
  _count: { select: { tasks: { where: { deletedAt: null } } } },
} satisfies Prisma.WorkLogSelect;

export type WorkLogDTO = Prisma.WorkLogGetPayload<{ select: typeof workLogSelect }>;

const own = (actor: Actor) => ({ companyId: actor.companyId, userId: actor.userId, deletedAt: null });

export async function listWorkLogs(actor: Actor, query: Partial<WorkLogListQuery> = {}) {
  return prisma.workLog.findMany({
    where: {
      ...own(actor),
      ...(query.projectId ? { projectId: query.projectId } : {}),
      ...(query.from || query.to
        ? { workDate: { ...(query.from && { gte: dateOnlyFromInput(query.from) }), ...(query.to && { lte: dateOnlyFromInput(query.to) }) } }
        : {}),
      ...(query.q
        ? { OR: [{ title: { contains: query.q, mode: "insensitive" } }, { content: { contains: query.q, mode: "insensitive" } }] }
        : {}),
    },
    orderBy: [{ workDate: "desc" }, { createdAt: "desc" }],
    take: 200,
    select: workLogSelect,
  });
}

export async function getWorkLog(actor: Actor, id: string) {
  const log = await prisma.workLog.findFirst({ where: { id, ...own(actor) }, select: workLogSelect });
  if (!log) throw Errors.notFound("İş kaydı");
  return log;
}

export async function createWorkLog(actor: Actor, input: WorkLogInput) {
  if (input.projectId) await assertVisibleProject(actor, input.projectId);
  const log = await prisma.workLog.create({
    data: {
      companyId: actor.companyId,
      userId: actor.userId,
      title: input.title,
      content: input.content,
      workDate: dateOnlyFromInput(input.workDate),
      projectId: input.projectId ?? null,
      category: input.category ?? null,
      priority: input.priority ?? null,
      completedItems: input.completedItems,
      pendingItems: input.pendingItems,
    },
    select: workLogSelect,
  });
  await logActivity({ companyId: actor.companyId, actorId: actor.userId, entityType: "WorkLog", entityId: log.id, action: "created" });
  return log;
}

export async function updateWorkLog(actor: Actor, id: string, input: WorkLogUpdateInput) {
  await getWorkLog(actor, id);
  if (input.projectId) await assertVisibleProject(actor, input.projectId);
  return prisma.workLog.update({
    where: { id },
    data: {
      title: input.title,
      content: input.content,
      workDate: input.workDate ? dateOnlyFromInput(input.workDate) : undefined,
      projectId: input.projectId,
      category: input.category,
      priority: input.priority,
      completedItems: input.completedItems,
      pendingItems: input.pendingItems,
    },
    select: workLogSelect,
  });
}

export async function deleteWorkLog(actor: Actor, id: string) {
  await getWorkLog(actor, id);
  await prisma.workLog.update({ where: { id }, data: { deletedAt: new Date() } });
}

/** Kayıtlarda kullanılmış kategoriler (öneri listesi için). */
export async function workLogCategories(actor: Actor) {
  const rows = await prisma.workLog.findMany({
    // Yalnızca kendi kayıtlarındaki kategoriler (başkalarının kayıtlarından bilgi sızmaz).
    where: { companyId: actor.companyId, userId: actor.userId, deletedAt: null, category: { not: null } },
    distinct: ["category"],
    select: { category: true },
    take: 50,
  });
  return rows.map((r) => r.category!).sort((a, b) => a.localeCompare(b, "tr"));
}
