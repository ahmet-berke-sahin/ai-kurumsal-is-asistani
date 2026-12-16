import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CalendarRange, FolderKanban, ListChecks, Plus, Users } from "lucide-react";
import { EmptyState } from "@/components/feedback/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { UserAvatar } from "@/components/layout/user-avatar";
import { ProjectFormDialog } from "@/components/projects/project-form-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { ProjectStatusBadge } from "@/components/work/badges";
import { fmt } from "@/lib/format";
import { PROJECT_STATUS, type ProjectStatusKey } from "@/lib/labels";
import { can } from "@/lib/permissions/roles";
import { requirePageContext } from "@/lib/tenant/page";
import { cn } from "@/lib/utils";
import { listProjects } from "@/services/project.service";
import { listTeamOptions } from "@/services/team.service";

export const metadata: Metadata = { title: "Projeler" };

export default function ProjectsPage({ searchParams }: PageProps<"/projeler">) {
  return (
    <Suspense fallback={<ProjectsSkeleton />}>
      <Projects searchParams={searchParams} />
    </Suspense>
  );
}

async function Projects({ searchParams }: { searchParams: PageProps<"/projeler">["searchParams"] }) {
  const ctx = await requirePageContext();
  const { durum } = await searchParams;
  const status = typeof durum === "string" && durum in PROJECT_STATUS ? (durum as ProjectStatusKey) : undefined;
  const projects = await listProjects(ctx, { status });
  const canCreate = can(ctx.role, "project:create");
  const teams = canCreate ? await listTeamOptions(ctx) : [];

  const createButton = canCreate && (
    <ProjectFormDialog
      teams={teams}
      trigger={
        <Button>
          <Plus />
          Yeni proje
        </Button>
      }
    />
  );

  return (
    <>
      <PageHeader
        title="Projeler"
        description={can(ctx.role, "project:read-all") ? "Şirketteki tüm projeler." : "Sahibi veya üyesi olduğunuz projeler."}
        actions={createButton}
      />

      <nav aria-label="Durum filtresi" className="mb-5 flex gap-1 overflow-x-auto">
        {[["", "Tümü"], ...Object.entries(PROJECT_STATUS)].map(([key, label]) => (
          <Link
            key={key}
            href={key ? `/projeler?durum=${key}` : "/projeler"}
            className={cn(
              "shrink-0 rounded-full border px-3 py-1 text-sm transition-colors",
              (status ?? "") === key ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted",
            )}
          >
            {label}
          </Link>
        ))}
      </nav>

      {projects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title={status ? "Bu durumda proje yok" : "Henüz projeniz yok"}
          description={canCreate ? "İlk projenizi oluşturun; görevleri, toplantıları ve iş kayıtlarını projeye bağlayın." : "Bir projeye üye eklendiğinizde burada görünür."}
          action={!status && createButton}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {projects.map((p) => (
            <Link key={p.id} href={`/projeler/${p.id}`} className="group rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <Card className="h-full gap-0 py-0 transition-shadow group-hover:shadow-md">
                <CardContent className="flex h-full flex-col gap-4 p-5">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="font-semibold leading-snug group-hover:underline">{p.name}</h3>
                    <ProjectStatusBadge status={p.status} />
                  </div>
                  {p.description && <p className="line-clamp-2 text-sm text-muted-foreground">{p.description}</p>}
                  <div className="mt-auto grid gap-2">
                    <div className="flex justify-between text-xs">
                      <span className="text-muted-foreground">İlerleme</span>
                      <span className="font-medium tabular-nums">%{p.progress}</span>
                    </div>
                    <Progress value={p.progress} className="h-1.5" aria-label={`${p.name} ilerleme`} />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <ListChecks className="size-3.5" />
                      {p.doneTasks}/{p.totalTasks} görev
                    </span>
                    {p.endDate && (
                      <span className="inline-flex items-center gap-1">
                        <CalendarRange className="size-3.5" />
                        {fmt.dateOnlyShort(p.endDate)}
                      </span>
                    )}
                    <span className="flex items-center gap-1" title={`${p.memberCount} üye`}>
                      <span className="flex -space-x-1.5">
                        {p.members.slice(0, 4).map((m) => (
                          <UserAvatar key={m.id} user={m} className="size-6 text-[9px] ring-2 ring-card" />
                        ))}
                      </span>
                      {p.memberCount > 4 && <span>+{p.memberCount - 4}</span>}
                      <Users className="sr-only" />
                    </span>
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}

function ProjectsSkeleton() {
  return (
    <div className="grid gap-6">
      <Skeleton className="h-10 w-64" />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-52 rounded-xl" />
        ))}
      </div>
    </div>
  );
}
