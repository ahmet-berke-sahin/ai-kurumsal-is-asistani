import { prisma } from "@/lib/db/prisma";
import { addDays, dateOnlyKey, dayKey, shortWeekday, startOfDay } from "@/lib/utils/dates";
import type { Actor } from "@/services/company.service";

/**
 * Kişisel dashboard verileri.
 *
 * Tüm sorgular hem aktif şirkete (`actor.companyId`) hem de kullanıcıya
 * (atanan görevler, kendi iş kayıtları, katıldığı toplantılar, üyesi olduğu
 * projeler) göre filtrelenir. Soft delete edilmiş kayıtlar dahil edilmez.
 */
export async function getDashboard(actor: Actor, now = new Date()) {
  const { companyId, userId } = actor;
  const todayStart = startOfDay(now);
  const weekStart = addDays(todayStart, -6); // bugün dahil son 7 gün
  const nextWeek = addDays(now, 7);

  const myTasks = { companyId, assigneeId: userId, deletedAt: null };
  const myProjects = {
    companyId,
    deletedAt: null,
    OR: [{ ownerId: userId }, { members: { some: { userId } } }],
  };

  const [
    statusCounts,
    completedToday,
    overdueCount,
    inProgressTasks,
    overdueTasks,
    projects,
    completedThisWeek,
    workLogsThisWeek,
    upcomingMeetings,
    recentWorkLogs,
  ] = await Promise.all([
    prisma.task.groupBy({ by: ["status"], where: myTasks, _count: { _all: true } }),
    prisma.task.count({ where: { ...myTasks, status: "DONE", completedAt: { gte: todayStart } } }),
    prisma.task.count({ where: { ...myTasks, status: { not: "DONE" }, dueDate: { lt: now } } }),
    prisma.task.findMany({
      where: { ...myTasks, status: { in: ["IN_PROGRESS", "WAITING"] } },
      orderBy: [{ dueDate: { sort: "asc", nulls: "last" } }, { updatedAt: "desc" }],
      take: 5,
      select: taskSelect,
    }),
    prisma.task.findMany({
      where: { ...myTasks, status: { not: "DONE" }, dueDate: { lt: now } },
      orderBy: { dueDate: "asc" },
      take: 5,
      select: taskSelect,
    }),
    prisma.project.findMany({
      where: { ...myProjects, status: "ACTIVE" },
      orderBy: { updatedAt: "desc" },
      take: 4,
      select: {
        id: true,
        name: true,
        endDate: true,
        _count: { select: { tasks: { where: { deletedAt: null } } } },
        tasks: { where: { deletedAt: null, status: "DONE" }, select: { id: true } },
      },
    }),
    prisma.task.findMany({
      where: { ...myTasks, status: "DONE", completedAt: { gte: weekStart } },
      select: { completedAt: true },
    }),
    prisma.workLog.findMany({
      where: { companyId, userId, deletedAt: null, workDate: { gte: new Date(dayKey(weekStart)) } },
      select: { workDate: true },
    }),
    prisma.meeting.findMany({
      where: {
        companyId,
        deletedAt: null,
        startsAt: { gte: now, lte: nextWeek },
        OR: [{ organizerId: userId }, { participants: { some: { userId } } }],
      },
      orderBy: { startsAt: "asc" },
      take: 4,
      select: {
        id: true,
        title: true,
        startsAt: true,
        location: true,
        project: { select: { name: true } },
        _count: { select: { participants: true } },
      },
    }),
    prisma.workLog.findMany({
      where: { companyId, userId, deletedAt: null },
      orderBy: [{ workDate: "desc" }, { createdAt: "desc" }],
      take: 5,
      select: {
        id: true,
        title: true,
        summary: true,
        content: true,
        workDate: true,
        category: true,
        project: { select: { name: true } },
      },
    }),
  ]);

  const count = (status: string) => statusCounts.find((s) => s.status === status)?._count._all ?? 0;

  // Son 7 günün her biri için tamamlanan görev ve iş kaydı sayısı.
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const weekly = days.map((d) => {
    const key = dayKey(d);
    return {
      key,
      label: shortWeekday(d),
      completedTasks: completedThisWeek.filter((t) => t.completedAt && dayKey(t.completedAt) === key).length,
      workLogs: workLogsThisWeek.filter((w) => dateOnlyKey(w.workDate) === key).length,
    };
  });

  return {
    stats: {
      completedToday,
      todo: count("TODO"),
      inProgress: count("IN_PROGRESS"),
      waiting: count("WAITING"),
      overdue: overdueCount,
      activeProjects: projects.length,
    },
    inProgressTasks,
    overdueTasks,
    projects: projects.map((p) => ({
      id: p.id,
      name: p.name,
      endDate: p.endDate,
      totalTasks: p._count.tasks,
      doneTasks: p.tasks.length,
      progress: p._count.tasks === 0 ? 0 : Math.round((p.tasks.length / p._count.tasks) * 100),
    })),
    weekly,
    weeklyTotals: {
      completedTasks: weekly.reduce((s, d) => s + d.completedTasks, 0),
      workLogs: weekly.reduce((s, d) => s + d.workLogs, 0),
    },
    upcomingMeetings,
    recentWorkLogs,
  };
}

const taskSelect = {
  id: true,
  title: true,
  status: true,
  priority: true,
  dueDate: true,
  project: { select: { name: true } },
} as const;

export type DashboardData = Awaited<ReturnType<typeof getDashboard>>;
