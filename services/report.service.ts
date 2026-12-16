import "server-only";
import { prisma } from "@/lib/db/prisma";
import { Errors } from "@/lib/errors";
import type { Prisma } from "@/lib/generated/prisma/client";
import { addDays, dayKey, zonedToUtc } from "@/lib/utils/dates";
import { REPORT_TYPE_LABELS, type ReportRequest, type ReportTypeKey } from "@/lib/validations/report";
import { assertVisibleProject, visibleMeetingWhere, visibleTaskWhere } from "@/services/access";
import type { Actor } from "@/services/company.service";

/**
 * Raporlar. `data` alanındaki her şey veritabanından HESAPLANIR (AI yok).
 * AI yorumu ayrı bir adımda üretilir ve `aiNarrative` alanında ayrı saklanır (bkz. services/ai/report-generator.ts).
 * Raporlar kişiseldir: yalnızca oluşturan kişi görür. İş kayıtları yalnızca kullanıcının kendi kayıtlarıdır.
 */

type TaskRow = { id: string; title: string; project: string | null; assignee: string | null; priority: string; dueDate: string | null; completedAt: string | null; overdue: boolean };

export type ReportData = {
  kind: "personal" | "project";
  project: { id: string; name: string; status: string } | null;
  totals: { completedTasks: number; openTasks: number; overdueTasks: number; workLogs: number; meetings: number; completedItems: number; progress: number | null };
  series: { key: string; label: string; completedTasks: number; workLogs: number }[];
  byProject: { name: string; completedTasks: number; workLogs: number }[];
  byMember: { name: string; completedTasks: number; openTasks: number }[];
  statusCounts: Record<string, number>;
  completedTasks: TaskRow[];
  openTasks: TaskRow[];
  workLogs: { id: string; title: string; date: string; project: string | null; completedItems: string[]; pendingItems: string[] }[];
  meetings: { id: string; title: string; startsAt: string; decisions: string[] }[];
};

const taskSelect = {
  id: true,
  title: true,
  priority: true,
  dueDate: true,
  completedAt: true,
  status: true,
  project: { select: { name: true } },
  assignee: { select: { name: true } },
} satisfies Prisma.TaskSelect;

const shortLabel = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", timeZone: "UTC" });

function toRow(t: Prisma.TaskGetPayload<{ select: typeof taskSelect }>, now: Date): TaskRow {
  return {
    id: t.id,
    title: t.title,
    project: t.project?.name ?? null,
    assignee: t.assignee?.name ?? null,
    priority: t.priority,
    dueDate: t.dueDate ? dayKey(t.dueDate) : null,
    completedAt: t.completedAt ? dayKey(t.completedAt) : null,
    overdue: t.status !== "DONE" && Boolean(t.dueDate && t.dueDate < now),
  };
}

function periodTitle(type: ReportTypeKey, from: string, to: string, projectName?: string) {
  const fmt = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const period = from === to ? fmt.format(new Date(from)) : fmt.formatRange(new Date(from), new Date(to));
  return `${projectName ? `${projectName} · ` : ""}${REPORT_TYPE_LABELS[type]} · ${period}`;
}

export async function buildReportData(actor: Actor, input: ReportRequest, now = new Date()): Promise<ReportData> {
  const start = zonedToUtc(`${input.from}T00:00`);
  const end = addDays(zonedToUtc(`${input.to}T00:00`), 1);
  const dateFrom = new Date(`${input.from}T00:00:00Z`);
  const dateTo = new Date(`${input.to}T00:00:00Z`);
  const taskWhere = await visibleTaskWhere(actor);

  let project: ReportData["project"] = null;
  if (input.type === "PROJECT") {
    await assertVisibleProject(actor, input.projectId!);
    const p = await prisma.project.findUniqueOrThrow({ where: { id: input.projectId! }, select: { id: true, name: true, status: true } });
    project = p;
  }

  // Kişisel raporda: kullanıcıya atanan görevler. Proje raporunda: projenin (görünür) tüm görevleri.
  const scope: Prisma.TaskWhereInput = project ? { projectId: project.id } : { assigneeId: actor.userId };

  const [completed, open, statusGroups, logs, meetings] = await Promise.all([
    prisma.task.findMany({
      where: { AND: [taskWhere, scope, { status: "DONE", completedAt: { gte: start, lt: end } }] },
      orderBy: { completedAt: "asc" },
      take: 300,
      select: taskSelect,
    }),
    prisma.task.findMany({
      where: { AND: [taskWhere, scope, { status: { not: "DONE" } }] },
      orderBy: [{ dueDate: { sort: "asc", nulls: "last" } }],
      take: 300,
      select: taskSelect,
    }),
    prisma.task.groupBy({ by: ["status"], where: { AND: [taskWhere, scope] }, _count: { _all: true } }),
    // İş kayıtları HER ZAMAN yalnızca kullanıcının kendi kayıtlarıdır (proje raporunda da).
    prisma.workLog.findMany({
      where: {
        companyId: actor.companyId,
        userId: actor.userId,
        deletedAt: null,
        workDate: { gte: dateFrom, lte: dateTo },
        ...(project ? { projectId: project.id } : {}),
      },
      orderBy: { workDate: "asc" },
      take: 200,
      select: { id: true, title: true, workDate: true, completedItems: true, pendingItems: true, project: { select: { name: true } } },
    }),
    prisma.meeting.findMany({
      where: { AND: [visibleMeetingWhere(actor), { startsAt: { gte: start, lt: end } }, project ? { projectId: project.id } : { participants: { some: { userId: actor.userId } } }] },
      orderBy: { startsAt: "asc" },
      take: 100,
      select: { id: true, title: true, startsAt: true, decisions: true },
    }),
  ]);

  const completedRows = completed.map((t) => toRow(t, now));
  const openRows = open.map((t) => toRow(t, now));
  const statusCounts = Object.fromEntries(statusGroups.map((g) => [g.status, g._count._all]));
  const totalInScope = statusGroups.reduce((s, g) => s + g._count._all, 0);

  // Günlük seri
  const series: ReportData["series"] = [];
  for (let d = new Date(dateFrom); d <= dateTo; d = new Date(d.getTime() + 86_400_000)) {
    const key = d.toISOString().slice(0, 10);
    series.push({
      key,
      label: shortLabel.format(d),
      completedTasks: completedRows.filter((t) => t.completedAt === key).length,
      workLogs: logs.filter((l) => l.workDate.toISOString().slice(0, 10) === key).length,
    });
  }

  const projectMap = new Map<string, { name: string; completedTasks: number; workLogs: number }>();
  const bump = (name: string | null, field: "completedTasks" | "workLogs") => {
    const key = name ?? "Projesiz";
    const row = projectMap.get(key) ?? { name: key, completedTasks: 0, workLogs: 0 };
    row[field]++;
    projectMap.set(key, row);
  };
  completedRows.forEach((t) => bump(t.project, "completedTasks"));
  logs.forEach((l) => bump(l.project?.name ?? null, "workLogs"));

  const memberMap = new Map<string, { name: string; completedTasks: number; openTasks: number }>();
  if (project) {
    const m = (name: string | null) => {
      const key = name ?? "Atanmamış";
      const row = memberMap.get(key) ?? { name: key, completedTasks: 0, openTasks: 0 };
      memberMap.set(key, row);
      return row;
    };
    completedRows.forEach((t) => m(t.assignee).completedTasks++);
    openRows.forEach((t) => m(t.assignee).openTasks++);
  }

  return {
    kind: project ? "project" : "personal",
    project,
    totals: {
      completedTasks: completedRows.length,
      openTasks: openRows.length,
      overdueTasks: openRows.filter((t) => t.overdue).length,
      workLogs: logs.length,
      meetings: meetings.length,
      completedItems: logs.reduce((s, l) => s + l.completedItems.length, 0),
      progress: project && totalInScope ? Math.round(((statusCounts.DONE ?? 0) / totalInScope) * 100) : null,
    },
    series,
    byProject: [...projectMap.values()].sort((a, b) => b.completedTasks + b.workLogs - (a.completedTasks + a.workLogs)),
    byMember: [...memberMap.values()].sort((a, b) => b.completedTasks - a.completedTasks),
    statusCounts,
    completedTasks: completedRows,
    openTasks: openRows,
    workLogs: logs.map((l) => ({
      id: l.id,
      title: l.title,
      date: l.workDate.toISOString().slice(0, 10),
      project: l.project?.name ?? null,
      completedItems: l.completedItems,
      pendingItems: l.pendingItems,
    })),
    meetings: meetings.map((m) => ({ id: m.id, title: m.title, startsAt: m.startsAt.toISOString(), decisions: m.decisions })),
  };
}

const reportSelect = {
  id: true,
  type: true,
  title: true,
  periodStart: true,
  periodEnd: true,
  scope: true,
  data: true,
  aiNarrative: true,
  createdAt: true,
} satisfies Prisma.ReportSelect;

const own = (actor: Actor) => ({ companyId: actor.companyId, createdById: actor.userId, deletedAt: null });

export async function createReport(actor: Actor, input: ReportRequest, now = new Date()) {
  const data = await buildReportData(actor, input, now);
  return prisma.report.create({
    data: {
      companyId: actor.companyId,
      createdById: actor.userId,
      type: input.type,
      title: periodTitle(input.type, input.from, input.to, data.project?.name),
      periodStart: new Date(`${input.from}T00:00:00Z`),
      periodEnd: new Date(`${input.to}T00:00:00Z`),
      scope: { projectId: input.projectId ?? null },
      data: data as unknown as Prisma.InputJsonValue,
    },
    select: { id: true },
  });
}

export async function listReports(actor: Actor) {
  return prisma.report.findMany({
    where: own(actor),
    orderBy: { createdAt: "desc" },
    take: 100,
    select: { id: true, type: true, title: true, periodStart: true, periodEnd: true, createdAt: true, aiNarrative: true },
  });
}

export async function getReport(actor: Actor, id: string) {
  const report = await prisma.report.findFirst({ where: { id, ...own(actor) }, select: reportSelect });
  if (!report) throw Errors.notFound("Rapor");
  return { ...report, data: report.data as unknown as ReportData };
}

export async function deleteReport(actor: Actor, id: string) {
  await getReport(actor, id);
  await prisma.report.update({ where: { id }, data: { deletedAt: new Date() } });
}
