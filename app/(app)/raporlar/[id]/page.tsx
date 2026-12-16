import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { AlertTriangle, ArrowLeft, CalendarDays, CheckCircle2, ClipboardList, Database, ListTodo, TrendingUp } from "lucide-react";
import { WeeklyChart } from "@/components/dashboard/weekly-chart";
import { DeleteReportButton, DownloadPdfButton, ReportNarrative } from "@/components/reports/report-actions";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { PriorityLabel } from "@/components/work/badges";
import { AppError } from "@/lib/errors";
import { fmt } from "@/lib/format";
import { TASK_STATUS_LABELS, type PriorityKey } from "@/lib/labels";
import { requirePageContext } from "@/lib/tenant/page";
import { REPORT_TYPE_LABELS, type ReportTypeKey } from "@/lib/validations/report";
import { aiAccess } from "@/services/ai/access";
import { getReport } from "@/services/report.service";

export const metadata: Metadata = { title: "Rapor" };

export default function ReportDetailPage(props: PageProps<"/raporlar/[id]">) {
  return (
    <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
      <ReportDetail {...props} />
    </Suspense>
  );
}

async function ReportDetail({ params }: PageProps<"/raporlar/[id]">) {
  const ctx = await requirePageContext("report:own");
  const { id } = await params;
  let report;
  try {
    report = await getReport(ctx, id);
  } catch (err) {
    if (err instanceof AppError && err.code === "NOT_FOUND") notFound();
    throw err;
  }
  const ai = await aiAccess(ctx);
  const d = report.data;
  const type = report.type as ReportTypeKey;
  const showCompleted = type !== "PENDING_TASKS";
  const showOpen = type !== "COMPLETED_WORK";
  // Eski raporlarda bu alanlar yoktur: iş kayıtları içerikli kabul edilir.
  const workLogDetail = d.workLogDetail !== false;
  const showAssignee = Boolean(d.project) || d.kind === "team" || d.kind === "company";
  const hasMemberLogs = d.byMember.some((m) => m.workLogs !== undefined);

  return (
    <div className="grid grid-cols-1 gap-6">
      <div>
        <Link href="/raporlar" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" />
          Raporlar
        </Link>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <Badge variant="outline" className="mb-2 font-normal">{REPORT_TYPE_LABELS[type] ?? type}</Badge>
            <h2 className="text-2xl font-semibold tracking-tight">{report.title}</h2>
            {d.subject && (
              <p className="mt-1 text-sm">
                <span className="text-muted-foreground">{d.subject.label}:</span> <span className="font-medium">{d.subject.name}</span>
              </p>
            )}
            <p className="mt-1 text-sm text-muted-foreground">
              Dönem: {fmt.dateOnly(report.periodStart)} – {fmt.dateOnly(report.periodEnd)} · Oluşturuldu: {fmt.dateTime(report.createdAt)}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <DownloadPdfButton reportId={report.id} />
            <DeleteReportButton reportId={report.id} />
          </div>
        </div>
      </div>

      <ReportNarrative reportId={report.id} narrative={report.aiNarrative} ai={ai} />

      <section aria-label="Gerçek veriler" className="grid grid-cols-1 gap-6">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-semibold">
          <Database className="size-4 shrink-0 text-muted-foreground" />
          <span className="whitespace-nowrap">Gerçek veriler</span>
          <span className="font-normal text-muted-foreground">· rapor oluşturulduğu andaki kayıtlardan hesaplandı</span>
        </div>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <Kpi icon={CheckCircle2} label="Tamamlanan görev" value={d.totals.completedTasks} />
          <Kpi icon={ListTodo} label="Açık görev" value={d.totals.openTasks} />
          <Kpi icon={AlertTriangle} label="Geciken görev" value={d.totals.overdueTasks} tone={d.totals.overdueTasks ? "danger" : undefined} />
          <Kpi icon={ClipboardList} label="İş kaydı" value={d.totals.workLogs} />
          <Kpi icon={CalendarDays} label="Toplantı" value={d.totals.meetings} />
        </div>

        {d.project && d.totals.progress !== null && (
          <Card className="gap-3">
            <CardHeader><CardTitle className="flex items-center gap-2 text-sm"><TrendingUp className="size-4" />Proje ilerlemesi · %{d.totals.progress}</CardTitle></CardHeader>
            <CardContent className="grid gap-3">
              <Progress value={d.totals.progress} aria-label="Proje ilerlemesi" />
              <div className="flex flex-wrap gap-2 text-xs">
                {Object.entries(d.statusCounts).map(([s, n]) => <Badge key={s} variant="secondary" className="font-normal">{TASK_STATUS_LABELS[s as keyof typeof TASK_STATUS_LABELS] ?? s}: {n}</Badge>)}
              </div>
            </CardContent>
          </Card>
        )}

        {d.series.length > 1 && (
          <Card className="gap-3">
            <CardHeader><CardTitle className="text-sm">Günlere göre dağılım</CardTitle></CardHeader>
            <CardContent><WeeklyChart data={d.series} /></CardContent>
          </Card>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {d.byProject.length > 0 && (
            <Card className="gap-3">
              <CardHeader><CardTitle className="text-sm">Projelere göre</CardTitle></CardHeader>
              <CardContent>
                <SimpleTable head={["Proje", "Tamamlanan görev", "İş kaydı"]} rows={d.byProject.map((p) => [p.name, p.completedTasks, p.workLogs])} />
              </CardContent>
            </Card>
          )}
          {d.byMember.length > 0 && (
            <Card className="gap-3">
              <CardHeader><CardTitle className="text-sm">Çalışanlara göre</CardTitle></CardHeader>
              <CardContent>
                <SimpleTable
                  head={hasMemberLogs ? ["Çalışan", "Tamamlanan", "Açık", "İş kaydı"] : ["Çalışan", "Tamamlanan", "Açık"]}
                  rows={d.byMember.map((m) => (hasMemberLogs ? [m.name, m.completedTasks, m.openTasks, m.workLogs ?? 0] : [m.name, m.completedTasks, m.openTasks]))}
                />
              </CardContent>
            </Card>
          )}
        </div>

        {showCompleted && (
          <Section title={`Tamamlanan görevler (${d.completedTasks.length})`} empty="Bu dönemde tamamlanan görev yok.">
            {d.completedTasks.map((t) => (
              <TaskLine key={t.id} id={t.id} title={t.title} meta={[t.project, t.assignee && showAssignee ? t.assignee : null, t.completedAt && `Tamamlandı: ${fmt.dateOnlyShort(t.completedAt)}`]} priority={t.priority as PriorityKey} />
            ))}
          </Section>
        )}
        {showOpen && (
          <Section title={`Açık görevler (${d.openTasks.length})`} empty="Açık görev yok.">
            {d.openTasks.map((t) => (
              <TaskLine key={t.id} id={t.id} title={t.title} danger={t.overdue} meta={[t.project, t.assignee && showAssignee ? t.assignee : null, t.dueDate && `${t.overdue ? "Gecikti" : "Teslim"}: ${fmt.dateOnlyShort(t.dueDate)}`]} priority={t.priority as PriorityKey} />
            ))}
          </Section>
        )}
        {type !== "PENDING_TASKS" && !workLogDetail && (
          <Card className="gap-1 px-4 py-3">
            <p className="text-sm font-semibold">İş kayıtları: {d.totals.workLogs}</p>
            <p className="text-xs text-muted-foreground">
              Başkalarının iş kayıtları bu raporda yalnızca adet olarak sayılır; başlık ve içerikleri sahibine özeldir. Dağılım yukarıdaki grafik ve tablolarda.
            </p>
          </Card>
        )}
        {type !== "PENDING_TASKS" && workLogDetail && (
          <Section title={`İş kayıtlarım (${d.workLogs.length})`} empty="Bu dönemde iş kaydınız yok.">
            {d.workLogs.map((l) => (
              <li key={l.id} className="px-4 py-3">
                <Link href={`/is-kayitlari?baslangic=${l.date}&bitis=${l.date}`} className="font-medium hover:underline">{l.title}</Link>
                <p className="text-xs text-muted-foreground">{fmt.dateOnly(l.date)}{l.project && ` · ${l.project}`}{l.completedItems.length > 0 && ` · ${l.completedItems.length} tamamlanan madde`}</p>
              </li>
            ))}
          </Section>
        )}
        {d.meetings.length > 0 && (
          <Section title={`Toplantılar (${d.meetings.length})`} empty="">
            {d.meetings.map((m) => (
              <li key={m.id} className="px-4 py-3">
                <Link href={`/toplantilar/${m.id}`} className="font-medium hover:underline">{m.title}</Link>
                <p className="text-xs text-muted-foreground">{fmt.dateTime(m.startsAt)}{m.decisions.length > 0 && ` · ${m.decisions.length} karar`}</p>
              </li>
            ))}
          </Section>
        )}
      </section>
    </div>
  );
}

function Kpi({ icon: Icon, label, value, tone }: { icon: typeof CheckCircle2; label: string; value: number; tone?: "danger" }) {
  return (
    <Card className="gap-1 px-4 py-3">
      <Icon className={tone === "danger" ? "size-4 text-destructive" : "size-4 text-muted-foreground"} />
      <p className={tone === "danger" ? "text-2xl font-semibold text-destructive" : "text-2xl font-semibold"}>{value}</p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </Card>
  );
}

function Section({ title, empty, children }: { title: string; empty: string; children: ReactNode[] }) {
  return (
    <Card className="gap-0 py-0">
      <h3 className="border-b px-4 py-3 text-sm font-semibold">{title}</h3>
      {children.length === 0 ? <p className="px-4 py-3 text-sm text-muted-foreground">{empty}</p> : <ul className="divide-y">{children}</ul>}
    </Card>
  );
}

function TaskLine({ id, title, meta, priority, danger }: { id: string; title: string; meta: (string | null | false)[]; priority: PriorityKey; danger?: boolean }) {
  return (
    <li className="flex items-center gap-3 px-4 py-2.5">
      <div className="min-w-0 flex-1">
        <Link href={`/gorevler?gorev=${id}`} className="font-medium hover:underline">{title}</Link>
        <p className={danger ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>{meta.filter(Boolean).join(" · ") || "—"}</p>
      </div>
      <PriorityLabel priority={priority} />
    </li>
  );
}

function SimpleTable({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="text-left text-xs text-muted-foreground">{head.map((h, i) => <th key={h} className={i ? "py-1.5 text-right font-medium" : "py-1.5 font-medium"}>{h}</th>)}</tr>
      </thead>
      <tbody className="divide-y">
        {rows.map((r, i) => (
          <tr key={i}>{r.map((c, j) => <td key={j} className={j ? "py-2 text-right tabular-nums" : "py-2"}>{c}</td>)}</tr>
        ))}
      </tbody>
    </table>
  );
}
