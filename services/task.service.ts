import type { Prisma, TaskStatus } from "@/lib/generated/prisma/client";
import { prisma } from "@/lib/db/prisma";
import { textSearch } from "@/lib/search";
import { diff, logActivity } from "@/lib/activity";
import { Errors } from "@/lib/errors";
import { can } from "@/lib/permissions/roles";
import { addDays, endOfDayFromInput, startOfDay } from "@/lib/utils/dates";
import type { TaskInput, TaskListQuery, TaskUpdateInput } from "@/lib/validations/work";
import { assertActiveMembers, assertVisibleProject, canManageProject, visibleMeetingWhere, visibleTaskWhere } from "@/services/access";
import type { Actor } from "@/services/company.service";
import { notify } from "@/services/notification.service";

export const taskSelect = {
  id: true,
  title: true,
  description: true,
  status: true,
  priority: true,
  dueDate: true,
  completedAt: true,
  position: true,
  source: true,
  createdAt: true,
  updatedAt: true,
  project: { select: { id: true, name: true } },
  assignee: { select: { id: true, name: true, image: true } },
  creator: { select: { id: true, name: true } },
  meeting: { select: { id: true, title: true } },
  workLog: { select: { id: true, title: true } },
} satisfies Prisma.TaskSelect;

export type TaskDTO = Prisma.TaskGetPayload<{ select: typeof taskSelect }>;

const toDue = (v: string | null | undefined) => (v === undefined ? undefined : v ? endOfDayFromInput(v) : null);

/** Kanban ve proje sayfası için tek seferde getirilen en fazla görev. Liste görünümü sayfalıdır. */
export const TASK_LIST_LIMIT = 500;
export const TASK_PAGE_SIZE = 25;

function dueWhere(due: TaskListQuery["due"], now: Date): Prisma.TaskWhereInput {
  const today = startOfDay(now);
  switch (due) {
    case "overdue":
      return { status: { not: "DONE" }, dueDate: { lt: now } };
    case "today":
      return { dueDate: { gte: today, lt: addDays(today, 1) } };
    case "week":
      return { dueDate: { gte: today, lt: addDays(today, 7) } };
    case "none":
      return { dueDate: null };
    default:
      return {};
  }
}

async function taskWhere(actor: Actor, query: Partial<TaskListQuery>, now: Date): Promise<Prisma.TaskWhereInput> {
  return {
    AND: [
      await visibleTaskWhere(actor),
      query.scope === "mine" ? { assigneeId: actor.userId } : {},
      query.scope === "created" ? { creatorId: actor.userId } : {},
      query.status ? { status: query.status } : {},
      query.priority ? { priority: query.priority } : {},
      query.projectId ? { projectId: query.projectId } : {},
      query.assigneeId ? { assigneeId: query.assigneeId } : {},
      query.q ? textSearch(["title"], query.q) : {},
      dueWhere(query.due, now),
    ],
  };
}

/**
 * Sıralama. "due": açık görevler önce (tamamlanma tarihi boş), teslim tarihine göre; tamamlananlar en son,
 * en yeni tamamlanan önce. completedAt, durum DONE olduğunda dolar ve yeniden açılınca boşalır (updateTask).
 * Öncelik enum'u LOW < MEDIUM < HIGH < URGENT sırasındadır; "desc" önce acil olanları getirir.
 */
function taskOrder(sort: TaskListQuery["sort"] | undefined): Prisma.TaskOrderByWithRelationInput[] {
  const tie: Prisma.TaskOrderByWithRelationInput = { id: "asc" };
  switch (sort) {
    case "priority":
      return [{ completedAt: { sort: "desc", nulls: "first" } }, { priority: "desc" }, { dueDate: { sort: "asc", nulls: "last" } }, tie];
    case "updated":
      return [{ updatedAt: "desc" }, tie];
    case "created":
      return [{ createdAt: "desc" }, tie];
    default:
      return [{ completedAt: { sort: "desc", nulls: "first" } }, { dueDate: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }, tie];
  }
}

/** Kanban / proje sayfası: filtrelenmiş görevler (en fazla TASK_LIST_LIMIT), kanban sırasına göre. */
export async function listTasks(actor: Actor, query: Partial<TaskListQuery> = {}, now = new Date()) {
  return prisma.task.findMany({
    where: await taskWhere(actor, query, now),
    orderBy: [{ position: "asc" }, { createdAt: "desc" }],
    take: TASK_LIST_LIMIT,
    select: taskSelect,
  });
}

/** Liste görünümü: sayfalı, sunucuda sıralanmış görevler ve toplam sayı. */
export async function listTasksPage(actor: Actor, query: Partial<TaskListQuery> = {}, now = new Date(), pageSize = TASK_PAGE_SIZE) {
  const where = await taskWhere(actor, query, now);
  const total = await prisma.task.count({ where });
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, query.page ?? 1), pageCount);
  const items = await prisma.task.findMany({
    where,
    orderBy: taskOrder(query.sort),
    skip: (page - 1) * pageSize,
    take: pageSize,
    select: taskSelect,
  });
  return { items, total, page, pageCount, pageSize };
}

export async function getTask(actor: Actor, taskId: string) {
  const task = await prisma.task.findFirst({ where: { AND: [{ id: taskId }, await visibleTaskWhere(actor)] }, select: taskSelect });
  if (!task) throw Errors.notFound("Görev");
  return task;
}

/** Görevin geçmişi (ActivityLog) — görevi görebilen herkes görebilir. */
export async function taskActivity(actor: Actor, taskId: string) {
  await getTask(actor, taskId);
  return prisma.activityLog.findMany({
    where: { companyId: actor.companyId, entityType: "Task", entityId: taskId },
    orderBy: { createdAt: "desc" },
    take: 50,
    select: { id: true, action: true, changes: true, createdAt: true, actor: { select: { name: true } } },
  });
}

async function assertAssignable(actor: Actor, assigneeId: string | null | undefined) {
  if (!assigneeId) return;
  if (assigneeId !== actor.userId && !can(actor.role, "task:assign")) {
    throw Errors.forbidden("Başkasına görev atama yetkiniz yok.");
  }
  await assertActiveMembers(actor.companyId, [assigneeId]);
}

async function notifyAssignee(actor: Actor & { name?: string }, task: { id: string; title: string }, assigneeId: string | null | undefined) {
  if (!assigneeId || assigneeId === actor.userId) return;
  const me = await prisma.user.findUnique({ where: { id: actor.userId }, select: { name: true } });
  await notify({
    userId: assigneeId,
    companyId: actor.companyId,
    type: "TASK_ASSIGNED",
    title: "Yeni görev atandı",
    body: `${me?.name ?? "Bir ekip arkadaşınız"} size "${task.title}" görevini atadı.`,
    link: `/gorevler?gorev=${task.id}`,
  });
}

/** Sütunun sonuna eklemek için sıradaki pozisyon. */
async function nextPosition(companyId: string, status: TaskStatus) {
  const last = await prisma.task.aggregate({ where: { companyId, status, deletedAt: null }, _max: { position: true } });
  return (last._max.position ?? 0) + 1024;
}

export async function createTask(actor: Actor, input: TaskInput, opts: { source?: "MANUAL" | "MEETING" | "AI" } = {}) {
  if (!can(actor.role, "task:create")) throw Errors.forbidden();
  if (input.projectId) await assertVisibleProject(actor, input.projectId);
  if (input.meetingId) {
    const m = await prisma.meeting.count({ where: { AND: [{ id: input.meetingId }, visibleMeetingWhere(actor)] } });
    if (!m) throw Errors.notFound("Toplantı");
  }
  if (input.workLogId) {
    const w = await prisma.workLog.count({ where: { id: input.workLogId, companyId: actor.companyId, userId: actor.userId, deletedAt: null } });
    if (!w) throw Errors.notFound("İş kaydı");
  }
  const assigneeId = input.assigneeId === undefined ? actor.userId : input.assigneeId;
  await assertAssignable(actor, assigneeId);

  const task = await prisma.$transaction(async (tx) => {
    const created = await tx.task.create({
      data: {
        companyId: actor.companyId,
        title: input.title,
        description: input.description ?? null,
        status: input.status,
        priority: input.priority,
        dueDate: toDue(input.dueDate) ?? null,
        completedAt: input.status === "DONE" ? new Date() : null,
        assigneeId,
        creatorId: actor.userId,
        projectId: input.projectId ?? null,
        meetingId: input.meetingId ?? null,
        workLogId: input.workLogId ?? null,
        source: opts.source ?? (input.meetingId ? "MEETING" : "MANUAL"),
        position: await nextPosition(actor.companyId, input.status),
      },
      select: taskSelect,
    });
    await logActivity({ companyId: actor.companyId, actorId: actor.userId, entityType: "Task", entityId: created.id, action: "created" }, tx);
    return created;
  });

  await notifyAssignee(actor, task, assigneeId);
  return task;
}

/**
 * Düzenleme yetkisi: görevin atananı, oluşturanı, proje yöneticisi veya ADMIN.
 * Ekip lideri yönetici görevi görebilir; atama değişikliği için ayrıca `task:assign` gerekir.
 */
async function assertCanEdit(actor: Actor, task: { assigneeId: string | null; creatorId: string | null; projectId: string | null }) {
  if (can(actor.role, "project:update-any")) return;
  if (task.assigneeId === actor.userId || task.creatorId === actor.userId) return;
  if (can(actor.role, "task:assign")) return; // görebildiği görevleri (ekip/proje) yönetebilir
  if (task.projectId && (await canManageProject(actor, task.projectId))) return;
  throw Errors.forbidden("Bu görevi düzenleme yetkiniz yok.");
}

export async function updateTask(actor: Actor, taskId: string, input: TaskUpdateInput) {
  const before = await prisma.task.findFirst({ where: { AND: [{ id: taskId }, await visibleTaskWhere(actor)] } });
  if (!before) throw Errors.notFound("Görev");
  await assertCanEdit(actor, before);

  if (input.assigneeId !== undefined && input.assigneeId !== before.assigneeId) {
    await assertAssignable(actor, input.assigneeId);
  }
  if (input.projectId) await assertVisibleProject(actor, input.projectId);

  const data: Prisma.TaskUncheckedUpdateInput & Record<string, unknown> = {
    title: input.title,
    description: input.description,
    status: input.status,
    priority: input.priority,
    dueDate: toDue(input.dueDate),
    assigneeId: input.assigneeId,
    projectId: input.projectId,
    position: input.position,
  };
  if (input.status && input.status !== before.status) {
    data.completedAt = input.status === "DONE" ? new Date() : null;
    if (input.position === undefined) data.position = await nextPosition(actor.companyId, input.status);
  }

  const { position: _p, ...tracked } = data;
  void _p;
  const changes = diff(before as unknown as Record<string, unknown>, {
    ...tracked,
    completedAt: undefined,
  });

  const task = await prisma.$transaction(async (tx) => {
    const updated = await tx.task.update({ where: { id: taskId }, data, select: taskSelect });
    if (Object.keys(changes).length) {
      await logActivity(
        { companyId: actor.companyId, actorId: actor.userId, entityType: "Task", entityId: taskId, action: "updated", changes: changes as Prisma.InputJsonValue },
        tx,
      );
    }
    return updated;
  });

  if (input.assigneeId !== undefined && input.assigneeId !== before.assigneeId) {
    await notifyAssignee(actor, task, input.assigneeId);
  }
  return task;
}

/** Silme: oluşturan, proje yöneticisi veya ADMIN (atanan kişi silemez, yalnızca durumunu değiştirir). */
export async function deleteTask(actor: Actor, taskId: string) {
  const task = await prisma.task.findFirst({ where: { AND: [{ id: taskId }, await visibleTaskWhere(actor)] } });
  if (!task) throw Errors.notFound("Görev");
  const allowed =
    can(actor.role, "project:update-any") ||
    task.creatorId === actor.userId ||
    (task.projectId ? await canManageProject(actor, task.projectId) : false);
  if (!allowed) throw Errors.forbidden("Bu görevi silme yetkiniz yok.");

  await prisma.task.update({ where: { id: taskId }, data: { deletedAt: new Date() } });
  await logActivity({ companyId: actor.companyId, actorId: actor.userId, entityType: "Task", entityId: taskId, action: "deleted" });
}
