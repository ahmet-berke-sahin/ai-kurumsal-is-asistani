import Link from "next/link";
import { CalendarDays, ClipboardList, FolderKanban, ListChecks, MapPin, Users } from "lucide-react";
import type { ReactNode } from "react";
import { EmptyState } from "@/components/feedback/empty-state";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { appConfig } from "@/config/app.config";
import { PRIORITY, TASK_STATUS } from "@/lib/labels";
import { cn } from "@/lib/utils";
import type { DashboardData } from "@/services/dashboard.service";

const TZ = appConfig.timeZone;
const dateFmt = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", timeZone: TZ });
const dateOnlyFmt = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", timeZone: "UTC" });
const timeFmt = new Intl.DateTimeFormat("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: TZ });
const weekdayFmt = new Intl.DateTimeFormat("tr-TR", { weekday: "long", timeZone: TZ });

export function WidgetCard({
  title,
  description,
  children,
  className,
  action,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  className?: string;
  action?: ReactNode;
}) {
  return (
    <Card className={cn("gap-0 py-0", className)}>
      <CardHeader className="flex flex-row items-start justify-between gap-2 border-b px-5 py-4">
        <div>
          <CardTitle className="text-sm font-semibold">{title}</CardTitle>
          {description && <CardDescription className="mt-0.5 text-xs">{description}</CardDescription>}
        </div>
        {action}
      </CardHeader>
      <CardContent className="p-0">{children}</CardContent>
    </Card>
  );
}

type TaskRow = DashboardData["inProgressTasks"][number];

export function TaskList({ tasks, empty, overdue = false }: { tasks: TaskRow[]; empty: string; overdue?: boolean }) {
  if (tasks.length === 0) return <EmptyState compact icon={ListChecks} title={empty} />;
  return (
    <ul className="divide-y">
      {tasks.map((t) => (
        <li key={t.id}>
          <Link href={`/gorevler?gorev=${t.id}`} className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-muted/50">
          <span className={cn("size-2 shrink-0 rounded-full", PRIORITY[t.priority].dot)} title={`Öncelik: ${PRIORITY[t.priority].label}`} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{t.title}</p>
            <p className="truncate text-xs text-muted-foreground">{t.project?.name ?? "Projesiz"}</p>
          </div>
          {t.dueDate && (
            <span className={cn("shrink-0 text-xs tabular-nums", overdue ? "font-medium text-destructive" : "text-muted-foreground")}>
              {dateFmt.format(t.dueDate)}
            </span>
          )}
          <Badge variant="secondary" className={cn("hidden shrink-0 border-0 sm:inline-flex", TASK_STATUS[t.status].tone)}>
            {TASK_STATUS[t.status].label}
          </Badge>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function ProjectProgressList({ projects }: { projects: DashboardData["projects"] }) {
  if (projects.length === 0) {
    return <EmptyState compact icon={FolderKanban} title="Aktif projeniz yok" description="Üyesi olduğunuz aktif projeler burada görünür." />;
  }
  return (
    <ul className="divide-y">
      {projects.map((p) => (
        <li key={p.id}>
          <Link href={`/projeler/${p.id}`} className="block px-5 py-3.5 transition-colors hover:bg-muted/50">
          <div className="flex items-baseline justify-between gap-2">
            <p className="truncate text-sm font-medium">{p.name}</p>
            <span className="shrink-0 text-xs font-medium tabular-nums">%{p.progress}</span>
          </div>
          <Progress value={p.progress} className="mt-2 h-1.5" aria-label={`${p.name} ilerleme`} />
          <p className="mt-1.5 text-xs text-muted-foreground">
            {p.doneTasks}/{p.totalTasks} görev tamamlandı
            {p.endDate && ` · Bitiş ${dateOnlyFmt.format(p.endDate)}`}
          </p>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function UpcomingMeetings({ meetings }: { meetings: DashboardData["upcomingMeetings"] }) {
  if (meetings.length === 0) {
    return <EmptyState compact icon={CalendarDays} title="Önümüzdeki 7 günde toplantı yok" />;
  }
  return (
    <ul className="divide-y">
      {meetings.map((m) => (
        <li key={m.id}>
          <Link href={`/toplantilar/${m.id}`} className="flex gap-3 px-5 py-3 transition-colors hover:bg-muted/50">
          <div className="grid w-12 shrink-0 place-items-center rounded-lg bg-accent py-1.5 text-accent-foreground">
            <span className="text-[10px] uppercase">{dateFmt.format(m.startsAt).split(" ")[1]}</span>
            <span className="text-base leading-none font-semibold">{dateFmt.format(m.startsAt).split(" ")[0]}</span>
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{m.title}</p>
            <p className="truncate text-xs text-muted-foreground">
              {weekdayFmt.format(m.startsAt)} {timeFmt.format(m.startsAt)}
              {m.project && ` · ${m.project.name}`}
            </p>
            <p className="mt-0.5 flex items-center gap-3 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <Users className="size-3" />
                {m._count.participants} katılımcı
              </span>
              {m.location && (
                <span className="inline-flex min-w-0 items-center gap-1">
                  <MapPin className="size-3 shrink-0" />
                  <span className="truncate">{m.location}</span>
                </span>
              )}
            </p>
          </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function RecentWorkLogs({ logs }: { logs: DashboardData["recentWorkLogs"] }) {
  if (logs.length === 0) {
    return <EmptyState compact icon={ClipboardList} title="Henüz iş kaydınız yok" description="Günlük olarak yaptığınız işler burada listelenir." />;
  }
  return (
    <ul className="divide-y">
      {logs.map((l) => (
        <li key={l.id} className="px-5 py-3">
          <div className="flex items-center gap-2">
            <p className="min-w-0 flex-1 truncate text-sm font-medium">{l.title}</p>
            <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{dateOnlyFmt.format(l.workDate)}</span>
          </div>
          <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{l.summary ?? l.content}</p>
          {(l.project || l.category) && (
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {l.project && <Badge variant="outline" className="text-[10px] font-normal">{l.project.name}</Badge>}
              {l.category && <Badge variant="secondary" className="text-[10px] font-normal">{l.category}</Badge>}
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
