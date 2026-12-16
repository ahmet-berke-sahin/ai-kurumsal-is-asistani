import "server-only";
import { prisma } from "@/lib/db/prisma";
import { Errors } from "@/lib/errors";
import type { Prisma } from "@/lib/generated/prisma/client";
import { addDays, dayKey, zonedToUtc } from "@/lib/utils/dates";
import { can } from "@/lib/permissions/roles";
import { slugify } from "@/lib/utils/slug";
import { REPORT_TYPE_LABELS, REPORT_TYPE_PERMISSION, type ReportRequest, type ReportTypeKey } from "@/lib/validations/report";
import { assertVisibleProject, ledTeamUserIds, visibleMeetingWhere, visibleTaskWhere } from "@/services/access";
import { listTeamOptions } from "@/services/team.service";
import type { Actor } from "@/services/company.service";

/**
 * Raporlar. `data` alanındaki her şey veritabanından HESAPLANIR (AI yok).
 * AI yorumu ayrı bir adımda üretilir ve `aiNarrative` alanında ayrı saklanır (bkz. services/ai/report-generator.ts).
 * Raporlar kişiseldir: yalnızca oluşturan kişi görür.
 *
 * Kapsamlar ve yetki:
 *  - Kişisel türler (günlük/haftalık/aylık/tamamlanan/bekleyen): kullanıcının kendi görevleri ve İÇERİKLİ kendi iş kayıtları.
 *  - Proje: görünür projenin görevleri; iş kayıtları yine yalnızca kullanıcının kendi kayıtları.
 *  - Çalışan / Ekip (report:team): ADMIN herkes için; ekip yöneticisi yalnızca LİDERİ olduğu ekiplerin üyeleri için.
 *  - Şirket (report:company): yalnızca ADMIN.
 * Çalışan, ekip ve şirket raporlarında başkalarının iş kayıtları yalnızca ADET olarak sayılır;
 * başlık ve içerikleri rapora girmez. Özel notlar hiçbir rapora girmez.
 */

type TaskRow = { id: string; title: string; project: string | null; assignee: string | null; priority: string; dueDate: string | null; completedAt: string | null; overdue: boolean };

export type ReportKind = "personal" | "project" | "employee" | "team" | "company";

export type ReportData = {
  kind: ReportKind;
  project: { id: string; name: string; status: string } | null;
  /** Çalışan/ekip/şirket raporunun konusu. Eski raporlarda bulunmayabilir. */
  subject?: { label: string; name: string } | null;
  /** false → iş kayıtları yalnızca adet olarak sayıldı (içerik yok). Eski raporlarda bulunmaz (= true). */
  workLogDetail?: boolean;
  totals: { completedTasks: number; openTasks: number; overdueTasks: number; workLogs: number; meetings: number; completedItems: number; progress: number | null };
  series: { key: string; label: string; completedTasks: number; workLogs: number }[];
  byProject: { name: string; completedTasks: number; workLogs: number }[];
  byMember: { name: string; completedTasks: number; openTasks: number; workLogs?: number }[];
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
  assignee: { select: { id: true, name: true } },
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

function periodTitle(type: ReportTypeKey, from: string, to: string, subjectName?: string) {
  const fmt = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const period = from === to ? fmt.format(new Date(from)) : fmt.formatRange(new Date(from), new Date(to));
  return `${subjectName ? `${subjectName} · ` : ""}${REPORT_TYPE_LABELS[type]} · ${period}`;
}

/** Rapor kapsamı: kimin görevleri/iş kayıtları/toplantıları. Yetki burada denetlenir. */
type Scope = {
  kind: ReportKind;
  project: ReportData["project"];
  subject: ReportData["subject"];
  /** null → şirketteki herkes (yalnızca şirket raporu). */
  userIds: string[] | null;
  /** Ekip/şirket raporunda üye dağılımı için isimler. */
  members: { userId: string; name: string }[];
};

async function resolveScope(actor: Actor, input: ReportRequest): Promise<Scope> {
  if (!can(actor.role, REPORT_TYPE_PERMISSION[input.type])) throw Errors.forbidden();

  if (input.type === "PROJECT") {
    await assertVisibleProject(actor, input.projectId!);
    const project = await prisma.project.findUniqueOrThrow({ where: { id: input.projectId! }, select: { id: true, name: true, status: true } });
    return { kind: "project", project, subject: null, userIds: [actor.userId], members: [] };
  }

  if (input.type === "EMPLOYEE") {
    const member = await prisma.companyMember.findFirst({
      where: { id: input.memberId!, companyId: actor.companyId },
      select: { userId: true, user: { select: { name: true } } },
    });
    if (!member) throw Errors.notFound("Çalışan");
    if (!can(actor.role, "report:company")) {
      const allowed = await ledTeamUserIds(actor);
      // Varlığı sızdırmamak için yetkisiz durumda da "bulunamadı".
      if (!allowed.includes(member.userId)) throw Errors.notFound("Çalışan");
    }
    return {
      kind: "employee",
      project: null,
      subject: { label: "Çalışan", name: member.user.name },
      userIds: [member.userId],
      members: [{ userId: member.userId, name: member.user.name }],
    };
  }

  if (input.type === "TEAM") {
    const team = await prisma.team.findFirst({
      where: {
        id: input.teamId!,
        companyId: actor.companyId,
        deletedAt: null,
        ...(can(actor.role, "report:company") ? {} : { members: { some: { memberId: actor.memberId, isLead: true } } }),
      },
      select: {
        name: true,
        members: { where: { member: { status: "ACTIVE" } }, select: { member: { select: { userId: true, user: { select: { name: true } } } } } },
      },
    });
    if (!team) throw Errors.notFound("Ekip");
    const members = team.members.map((m) => ({ userId: m.member.userId, name: m.member.user.name }));
    return { kind: "team", project: null, subject: { label: "Ekip", name: team.name }, userIds: members.map((m) => m.userId), members };
  }

  if (input.type === "COMPANY") {
    const [company, members] = await Promise.all([
      prisma.company.findUniqueOrThrow({ where: { id: actor.companyId }, select: { name: true } }),
      prisma.companyMember.findMany({
        where: { companyId: actor.companyId, status: "ACTIVE" },
        select: { userId: true, user: { select: { name: true } } },
      }),
    ]);
    return {
      kind: "company",
      project: null,
      subject: { label: "Şirket", name: company.name },
      userIds: null,
      members: members.map((m) => ({ userId: m.userId, name: m.user.name })),
    };
  }

  return { kind: "personal", project: null, subject: null, userIds: [actor.userId], members: [] };
}

export async function buildReportData(actor: Actor, input: ReportRequest, now = new Date()): Promise<ReportData> {
  const start = zonedToUtc(`${input.from}T00:00`);
  const end = addDays(zonedToUtc(`${input.to}T00:00`), 1);
  const dateFrom = new Date(`${input.from}T00:00:00Z`);
  const dateTo = new Date(`${input.to}T00:00:00Z`);
  const scope = await resolveScope(actor, input);
  const { project } = scope;
  const aggregate = scope.kind === "employee" || scope.kind === "team" || scope.kind === "company";
  const taskWhere = await visibleTaskWhere(actor);

  // Görev kapsamı. Her durumda aktörün görebildiği görevlerle (taskWhere) kesişir.
  const taskScope: Prisma.TaskWhereInput = project
    ? { projectId: project.id }
    : scope.userIds === null
      ? {}
      : { assigneeId: { in: scope.userIds } };
  const workLogUsers: Prisma.WorkLogWhereInput = scope.userIds === null ? {} : { userId: { in: scope.userIds } };
  const meetingScope: Prisma.MeetingWhereInput = project
    ? { projectId: project.id }
    : scope.userIds === null
      ? {}
      : { participants: { some: { userId: { in: scope.userIds } } } };
  const workLogWhere: Prisma.WorkLogWhereInput = {
    AND: [
      { companyId: actor.companyId, deletedAt: null, workDate: { gte: dateFrom, lte: dateTo } },
      workLogUsers,
      project ? { projectId: project.id } : {},
    ],
  };

  const [completed, open, statusGroups, logs, logCounts, meetings] = await Promise.all([
    prisma.task.findMany({
      where: { AND: [taskWhere, taskScope, { status: "DONE", completedAt: { gte: start, lt: end } }] },
      orderBy: { completedAt: "asc" },
      take: 500,
      select: taskSelect,
    }),
    prisma.task.findMany({
      where: { AND: [taskWhere, taskScope, { status: { not: "DONE" } }] },
      orderBy: [{ dueDate: { sort: "asc", nulls: "last" } }],
      take: 500,
      select: taskSelect,
    }),
    prisma.task.groupBy({ by: ["status"], where: { AND: [taskWhere, taskScope] }, _count: { _all: true } }),
    // Kişisel/proje raporu: kullanıcının KENDİ iş kayıtları, içerikleriyle.
    aggregate
      ? Promise.resolve([])
      : prisma.workLog.findMany({
          where: workLogWhere,
          orderBy: { workDate: "asc" },
          take: 200,
          select: { id: true, title: true, workDate: true, completedItems: true, pendingItems: true, project: { select: { name: true } } },
        }),
    // Çalışan/ekip/şirket raporu: yalnızca ADET (gün, proje, kişi). Başlık ve içerik okunmaz.
    aggregate
      ? prisma.workLog.groupBy({ by: ["workDate", "projectId", "userId"], where: workLogWhere, _count: { _all: true } })
      : Promise.resolve([]),
    prisma.meeting.findMany({
      where: { AND: [visibleMeetingWhere(actor), { startsAt: { gte: start, lt: end } }, meetingScope] },
      orderBy: { startsAt: "asc" },
      take: 100,
      select: { id: true, title: true, startsAt: true, decisions: true },
    }),
  ]);

  const projectNames = new Map(
    aggregate && logCounts.some((g) => g.projectId)
      ? (
          await prisma.project.findMany({
            where: { companyId: actor.companyId, id: { in: [...new Set(logCounts.map((g) => g.projectId).filter((x): x is string => Boolean(x)))] } },
            select: { id: true, name: true },
          })
        ).map((p) => [p.id, p.name])
      : [],
  );
  // Ortak biçim: her iş kaydı (veya adet grubu) için gün, proje ve kişi.
  const logEntries: { date: string; project: string | null; userId: string | null; count: number }[] = aggregate
    ? logCounts.map((g) => ({
        date: g.workDate.toISOString().slice(0, 10),
        project: g.projectId ? (projectNames.get(g.projectId) ?? null) : null,
        userId: g.userId,
        count: g._count._all,
      }))
    : logs.map((l) => ({ date: l.workDate.toISOString().slice(0, 10), project: l.project?.name ?? null, userId: actor.userId, count: 1 }));
  const totalLogs = logEntries.reduce((s, e) => s + e.count, 0);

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
      workLogs: logEntries.filter((l) => l.date === key).reduce((s, e) => s + e.count, 0),
    });
  }

  const projectMap = new Map<string, { name: string; completedTasks: number; workLogs: number }>();
  const bump = (name: string | null, field: "completedTasks" | "workLogs", n = 1) => {
    const key = name ?? "Projesiz";
    const row = projectMap.get(key) ?? { name: key, completedTasks: 0, workLogs: 0 };
    row[field] += n;
    projectMap.set(key, row);
  };
  completedRows.forEach((t) => bump(t.project, "completedTasks"));
  logEntries.forEach((l) => bump(l.project, "workLogs", l.count));

  // Üye dağılımı: proje, ekip ve şirket raporlarında.
  const memberMap = new Map<string, { name: string; completedTasks: number; openTasks: number; workLogs?: number }>();
  if (project || scope.kind === "team" || scope.kind === "company") {
    const withLogs = scope.kind !== "project";
    for (const m of scope.members) memberMap.set(m.userId, { name: m.name, completedTasks: 0, openTasks: 0, ...(withLogs ? { workLogs: 0 } : {}) });
    const row = (id: string | null, name: string | null) => {
      const key = id ?? "__none";
      const r = memberMap.get(key) ?? { name: name ?? "Atanmamış", completedTasks: 0, openTasks: 0, ...(withLogs ? { workLogs: 0 } : {}) };
      memberMap.set(key, r);
      return r;
    };
    completed.forEach((t) => row(t.assignee?.id ?? null, t.assignee?.name ?? null).completedTasks++);
    open.forEach((t) => row(t.assignee?.id ?? null, t.assignee?.name ?? null).openTasks++);
    if (withLogs) {
      for (const e of logEntries) {
        const r = e.userId ? memberMap.get(e.userId) : undefined;
        if (r) r.workLogs = (r.workLogs ?? 0) + e.count;
      }
    }
  }

  return {
    kind: scope.kind,
    project,
    subject: scope.subject,
    workLogDetail: !aggregate,
    totals: {
      completedTasks: completedRows.length,
      openTasks: openRows.length,
      overdueTasks: openRows.filter((t) => t.overdue).length,
      workLogs: totalLogs,
      meetings: meetings.length,
      completedItems: logs.reduce((s, l) => s + l.completedItems.length, 0),
      progress: project && totalInScope ? Math.round(((statusCounts.DONE ?? 0) / totalInScope) * 100) : null,
    },
    series,
    byProject: [...projectMap.values()].sort((a, b) => b.completedTasks + b.workLogs - (a.completedTasks + a.workLogs)),
    byMember: [...memberMap.values()]
      .sort((a, b) => b.completedTasks - a.completedTasks || b.openTasks - a.openTasks || a.name.localeCompare(b.name, "tr"))
      .slice(0, 100),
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

/** Rapor formundaki seçenekler: aktörün rapor oluşturabileceği çalışanlar ve ekipler. */
export async function reportSubjects(actor: Actor) {
  if (!can(actor.role, "report:team")) return { members: [], teams: [] };
  const all = can(actor.role, "report:company");
  const userIds = all ? null : await ledTeamUserIds(actor);
  const [members, teams] = await Promise.all([
    prisma.companyMember.findMany({
      where: { companyId: actor.companyId, ...(userIds ? { userId: { in: userIds } } : {}) },
      orderBy: [{ status: "asc" }, { user: { name: "asc" } }],
      select: { id: true, status: true, user: { select: { name: true } } },
    }),
    listTeamOptions(actor),
  ]);
  return {
    members: members.map((m) => ({ id: m.id, name: m.status === "DISABLED" ? `${m.user.name} (devre dışı)` : m.user.name })),
    teams,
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
      title: periodTitle(input.type, input.from, input.to, data.project?.name ?? (data.kind === "company" ? undefined : data.subject?.name)),
      periodStart: new Date(`${input.from}T00:00:00Z`),
      periodEnd: new Date(`${input.to}T00:00:00Z`),
      scope: { projectId: input.projectId ?? null, memberId: input.memberId ?? null, teamId: input.teamId ?? null },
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

/** Raporun PDF'i. Yalnızca raporun sahibi indirebilir (getReport ile aynı kural). */
export async function reportPdf(actor: Actor, id: string, now = new Date()) {
  const report = await getReport(actor, id);
  const [company, user] = await Promise.all([
    prisma.company.findUniqueOrThrow({ where: { id: actor.companyId }, select: { name: true } }),
    prisma.user.findUniqueOrThrow({ where: { id: actor.userId }, select: { name: true } }),
  ]);
  const { renderReportPdf } = await import("@/services/pdf/report-pdf");
  const pdf = await renderReportPdf({ report, companyName: company.name, generatedBy: user.name, now });
  return { pdf, filename: pdfFilename(report.title, report.periodStart), title: report.title };
}

/**
 * ASCII dosya adı: başlığın dönem kısmı ("· 11–17 Aralık 2026") yerine başlangıç tarihi eklenir,
 * uzun konu adları kelime sınırında kısaltılır. Ör. "haftalik-calisma-raporu-2026-12-11.pdf".
 * Türkçe başlığın tamamı Content-Disposition'daki filename* alanında ayrıca gönderilir.
 */
export function pdfFilename(title: string, periodStart: Date) {
  const parts = title.split("·").map((p) => p.trim()).filter(Boolean);
  const words = (parts.length > 1 ? parts.slice(0, -1) : parts)
    .join(" ")
    .split(/\s+/)
    .filter((w) => /[\p{L}\p{N}]/u.test(w)) // slugify boş girdide "sirket" döndürür; harf/rakam içermeyenler atlanır
    .map(slugify);
  let slug = "";
  for (const w of words) {
    const next = slug ? `${slug}-${w}` : w;
    if (next.length > 50) break;
    slug = next;
  }
  return `${slug || "rapor"}-${dayKey(periodStart)}.pdf`;
}
