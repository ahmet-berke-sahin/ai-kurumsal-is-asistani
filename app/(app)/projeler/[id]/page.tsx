import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, CalendarDays, CalendarRange, ClipboardList, ListChecks, UserRound, Users, UsersRound } from "lucide-react";
import { EmptyState } from "@/components/feedback/empty-state";
import { MeetingList } from "@/components/meetings/meeting-list";
import { ProjectActions } from "@/components/projects/project-actions";
import { ProjectMembers } from "@/components/projects/project-members";
import { TasksView } from "@/components/tasks/tasks-view";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { ProjectStatusBadge } from "@/components/work/badges";
import { AppError } from "@/lib/errors";
import { fmt } from "@/lib/format";
import { can } from "@/lib/permissions/roles";
import { requirePageContext } from "@/lib/tenant/page";
import { cn } from "@/lib/utils";
import { listMeetings } from "@/services/meeting.service";
import { getProject, memberOptions, projectOptions } from "@/services/project.service";
import { listTasks } from "@/services/task.service";
import { listTeamOptions } from "@/services/team.service";
import { listWorkLogs } from "@/services/worklog.service";

export const metadata: Metadata = { title: "Proje detayı" };

const TABS = [
  { key: "gorevler", label: "Görevler", icon: ListChecks },
  { key: "toplantilar", label: "Toplantılar", icon: CalendarDays },
  { key: "kayitlar", label: "İş kayıtlarım", icon: ClipboardList },
  { key: "uyeler", label: "Üyeler", icon: Users },
] as const;
type TabKey = (typeof TABS)[number]["key"];

export default function ProjectDetailPage(props: PageProps<"/projeler/[id]">) {
  return (
    <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
      <ProjectDetail {...props} />
    </Suspense>
  );
}

async function ProjectDetail({ params, searchParams }: PageProps<"/projeler/[id]">) {
  const ctx = await requirePageContext();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const tab: TabKey = TABS.some((t) => t.key === sp.sekme) ? (sp.sekme as TabKey) : "gorevler";

  let project;
  try {
    project = await getProject(ctx, id);
  } catch (err) {
    if (err instanceof AppError && err.code === "NOT_FOUND") notFound();
    throw err;
  }

  const stats = [
    { label: "Toplam görev", value: project.taskCounts.total },
    { label: "Devam eden", value: project.taskCounts.inProgress },
    { label: "Bekleyen", value: project.taskCounts.todo + project.taskCounts.waiting },
    { label: "Tamamlanan", value: project.taskCounts.done },
  ];

  return (
    <div className="grid grid-cols-1 gap-6">
      <div>
        <Link href="/projeler" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" />
          Projeler
        </Link>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-2xl font-semibold tracking-tight">{project.name}</h2>
              <ProjectStatusBadge status={project.status} />
            </div>
            {project.description && <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{project.description}</p>}
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
              {project.owner && (
                <span className="inline-flex items-center gap-1">
                  <UserRound className="size-3.5" />
                  Sahibi: {project.owner.name}
                </span>
              )}
              {project.team && (
                <span className="inline-flex items-center gap-1">
                  <UsersRound className="size-3.5" />
                  Ekip: {project.team.name}
                </span>
              )}
              {(project.startDate || project.endDate) && (
                <span className="inline-flex items-center gap-1">
                  <CalendarRange className="size-3.5" />
                  {project.startDate ? fmt.dateOnlyShort(project.startDate) : "—"} → {project.endDate ? fmt.dateOnlyShort(project.endDate) : "—"}
                </span>
              )}
            </div>
          </div>
          {project.canManage && (
            <div className="flex shrink-0 gap-2">
              <ProjectActions project={project} teams={await listTeamOptions(ctx)} />
            </div>
          )}
        </div>
      </div>

      <Card className="py-0">
        <CardContent className="grid gap-4 p-5 sm:grid-cols-[1fr_auto] sm:items-center">
          <div>
            <div className="mb-2 flex justify-between text-sm">
              <span className="font-medium">İlerleme</span>
              <span className="font-semibold tabular-nums">%{project.progress}</span>
            </div>
            <Progress value={project.progress} className="h-2" aria-label="Proje ilerlemesi" />
          </div>
          <dl className="grid grid-cols-4 gap-4 sm:gap-6">
            {stats.map((s) => (
              <div key={s.label} className="text-center">
                <dt className="text-xs text-muted-foreground">{s.label}</dt>
                <dd className="text-lg font-semibold tabular-nums">{s.value}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>

      <nav aria-label="Proje bölümleri" className="-mb-2 flex gap-1 overflow-x-auto border-b">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={t.key === "gorevler" ? `/projeler/${id}` : `/projeler/${id}?sekme=${t.key}`}
            aria-current={tab === t.key ? "page" : undefined}
            className={cn(
              "-mb-px inline-flex shrink-0 items-center gap-2 border-b-2 px-3 py-2 text-sm transition-colors",
              tab === t.key ? "border-primary font-medium text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            <t.icon className="size-4" />
            {t.label}
          </Link>
        ))}
      </nav>

      <Suspense fallback={<Skeleton className="h-64 rounded-xl" />}>
        {tab === "gorevler" && <ProjectTasks ctx={ctx} projectId={id} view={sp.gorunum === "kanban" ? "kanban" : "list"} />}
        {tab === "toplantilar" && <ProjectMeetings ctx={ctx} projectId={id} />}
        {tab === "kayitlar" && <ProjectWorkLogs ctx={ctx} projectId={id} />}
        {tab === "uyeler" && (
          <ProjectMembersTab ctx={ctx} projectId={id} ownerId={project.owner?.id ?? null} members={project.members} canManage={project.canManage} />
        )}
      </Suspense>
    </div>
  );
}

type Ctx = Awaited<ReturnType<typeof requirePageContext>>;

async function ProjectTasks({ ctx, projectId, view }: { ctx: Ctx; projectId: string; view: "list" | "kanban" }) {
  const [tasks, projects, members] = await Promise.all([listTasks(ctx, { projectId }), projectOptions(ctx), memberOptions(ctx)]);
  return (
    <TasksView
      initialTasks={tasks}
      view={view}
      fixedProjectId={projectId}
      showFilters={false}
      ctx={{ currentUserId: ctx.userId, canAssign: can(ctx.role, "task:assign"), members, projects }}
    />
  );
}

async function ProjectMeetings({ ctx, projectId }: { ctx: Ctx; projectId: string }) {
  const [upcoming, past] = await Promise.all([
    listMeetings(ctx, { when: "upcoming", projectId }),
    listMeetings(ctx, { when: "past", projectId }),
  ]);
  if (upcoming.length + past.length === 0) {
    return <EmptyState icon={CalendarDays} title="Bu projede katıldığınız toplantı yok" description="Toplantı oluştururken projeyi seçtiğinizde burada listelenir." />;
  }
  return (
    <div className="grid gap-6">
      {upcoming.length > 0 && (
        <section className="grid gap-2">
          <h3 className="text-sm font-semibold">Yaklaşan</h3>
          <MeetingList meetings={upcoming} />
        </section>
      )}
      {past.length > 0 && (
        <section className="grid gap-2">
          <h3 className="text-sm font-semibold">Geçmiş</h3>
          <MeetingList meetings={past} past />
        </section>
      )}
    </div>
  );
}

async function ProjectWorkLogs({ ctx, projectId }: { ctx: Ctx; projectId: string }) {
  const logs = await listWorkLogs(ctx, { projectId });
  if (logs.length === 0) {
    return <EmptyState icon={ClipboardList} title="Bu projeye bağlı iş kaydınız yok" description="İş kayıtları kişiseldir; burada yalnızca kendi kayıtlarınız görünür." />;
  }
  return (
    <ul className="divide-y rounded-xl border bg-card">
      {logs.map((l) => (
        <li key={l.id} className="px-4 py-3">
          <div className="flex items-baseline justify-between gap-2">
            <p className="font-medium">{l.title}</p>
            <span className="shrink-0 text-xs text-muted-foreground">{fmt.dateOnlyShort(l.workDate)}</span>
          </div>
          <p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">{l.content}</p>
        </li>
      ))}
    </ul>
  );
}

async function ProjectMembersTab({
  ctx,
  projectId,
  ownerId,
  members,
  canManage,
}: {
  ctx: Ctx;
  projectId: string;
  ownerId: string | null;
  members: Awaited<ReturnType<typeof getProject>>["members"];
  canManage: boolean;
}) {
  const companyMembers = canManage ? await memberOptions(ctx) : [];
  return <ProjectMembers projectId={projectId} ownerId={ownerId} members={members} companyMembers={companyMembers} canManage={canManage} />;
}
