import type { Prisma } from "@/lib/generated/prisma/client";
import { prisma } from "@/lib/db/prisma";
import { textSearch } from "@/lib/search";
import { logActivity } from "@/lib/activity";
import { Errors } from "@/lib/errors";
import { dateOnlyFromInput, endOfDayFromInput } from "@/lib/utils/dates";
import type {
  WorkLogInput,
  WorkLogListQuery,
  WorkLogUpdateInput,
} from "@/lib/validations/work";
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

export type WorkLogDTO = Prisma.WorkLogGetPayload<{
  select: typeof workLogSelect;
}>;

const own = (actor: Actor) => ({
  companyId: actor.companyId,
  userId: actor.userId,
  deletedAt: null,
});

export const WORKLOG_PAGE_SIZE = 20;

function workLogWhere(actor: Actor, query: Partial<WorkLogListQuery>): Prisma.WorkLogWhereInput {
  return {
    // Arama koşulu AND içinde: ileride eklenecek başka OR koşullarının üzerine yazmaz.
    AND: [query.q ? textSearch(["title", "content"], query.q) : {}],
    ...own(actor),
    ...(query.projectId ? { projectId: query.projectId } : {}),
    ...(query.category ? { category: query.category } : {}),
    ...(query.from || query.to
      ? {
          workDate: {
            ...(query.from && { gte: dateOnlyFromInput(query.from) }),
            ...(query.to && { lte: dateOnlyFromInput(query.to) }),
          },
        }
      : {}),
  };
}

const workLogOrder: Prisma.WorkLogOrderByWithRelationInput[] = [{ workDate: "desc" }, { createdAt: "desc" }, { id: "asc" }];

/** Proje sayfası ve API dışı kullanım: en fazla 200 kayıt. */
export async function listWorkLogs(actor: Actor, query: Partial<WorkLogListQuery> = {}) {
  return prisma.workLog.findMany({ where: workLogWhere(actor, query), orderBy: workLogOrder, take: 200, select: workLogSelect });
}

/** İş kayıtlarım sayfası ve API: sayfalı liste ve toplam sayı. */
export async function listWorkLogsPage(actor: Actor, query: Partial<WorkLogListQuery> = {}, pageSize = WORKLOG_PAGE_SIZE) {
  const where = workLogWhere(actor, query);
  const total = await prisma.workLog.count({ where });
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, query.page ?? 1), pageCount);
  const items = await prisma.workLog.findMany({ where, orderBy: workLogOrder, skip: (page - 1) * pageSize, take: pageSize, select: workLogSelect });
  return { items, total, page, pageCount, pageSize };
}

export async function getWorkLog(actor: Actor, id: string) {
  const log = await prisma.workLog.findFirst({
    where: { id, ...own(actor) },
    select: workLogSelect,
  });
  if (!log) throw Errors.notFound("İş kaydı");
  return log;
}

/**
 * İş kaydı oluşturur. `input.ai` varsa: kullanıcı AI analizini GÖRDÜ, düzenledi ve onayladı.
 * Yalnızca onaylanan görevler oluşturulur (kaynak: AI, sorumlu: kullanıcının kendisi);
 * analizin anlık görüntüsü denetim için `aiAnalysis` alanına yazılır. Hepsi tek işlemde.
 */
export async function createWorkLog(actor: Actor, input: WorkLogInput) {
  if (input.projectId) await assertVisibleProject(actor, input.projectId);
  const ai = input.ai;
  return prisma.$transaction(async (tx) => {
    const log = await tx.workLog.create({
      data: {
        summary: ai?.analysis.description ?? null,
        aiAnalysis: ai
          ? ({
              ...ai.analysis,
              provider: ai.provider,
              model: ai.model,
              approvedAt: new Date().toISOString(),
              approvedTasks: ai.tasks.map((t) => t.title),
            } as Prisma.InputJsonValue)
          : undefined,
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
    await logActivity(
      {
        companyId: actor.companyId,
        actorId: actor.userId,
        entityType: "WorkLog",
        entityId: log.id,
        action: "created",
      },
      tx,
    );

    if (ai && ai.tasks.length > 0) {
      const last = await tx.task.aggregate({
        where: { companyId: actor.companyId, status: "TODO", deletedAt: null },
        _max: { position: true },
      });
      let position = last._max.position ?? 0;
      for (const t of ai.tasks) {
        position += 1024;
        const task = await tx.task.create({
          data: {
            companyId: actor.companyId,
            title: t.title,
            priority: t.priority,
            dueDate: t.dueDate ? endOfDayFromInput(t.dueDate) : null,
            status: "TODO",
            source: "AI",
            position,
            assigneeId: actor.userId,
            creatorId: actor.userId,
            projectId: input.projectId ?? null,
            workLogId: log.id,
          },
          select: { id: true },
        });
        await logActivity(
          {
            companyId: actor.companyId,
            actorId: actor.userId,
            entityType: "Task",
            entityId: task.id,
            action: "created",
            changes: { source: [null, "AI"] },
          },
          tx,
        );
      }
    }
    return {
      ...log,
      _count: { tasks: log._count.tasks + (ai?.tasks.length ?? 0) },
    };
  });
}

export async function updateWorkLog(
  actor: Actor,
  id: string,
  input: WorkLogUpdateInput,
) {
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
  await prisma.workLog.update({
    where: { id },
    data: { deletedAt: new Date() },
  });
}

/** Kayıtlarda kullanılmış kategoriler (öneri listesi için). */
export async function workLogCategories(actor: Actor) {
  const rows = await prisma.workLog.findMany({
    // Yalnızca kendi kayıtlarındaki kategoriler (başkalarının kayıtlarından bilgi sızmaz).
    where: {
      companyId: actor.companyId,
      userId: actor.userId,
      deletedAt: null,
      category: { not: null },
    },
    distinct: ["category"],
    select: { category: true },
    take: 50,
  });
  return rows.map((r) => r.category!).sort((a, b) => a.localeCompare(b, "tr"));
}
