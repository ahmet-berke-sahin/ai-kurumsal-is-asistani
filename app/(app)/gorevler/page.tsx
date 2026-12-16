import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { TasksView } from "@/components/tasks/tasks-view";
import { Skeleton } from "@/components/ui/skeleton";
import { can } from "@/lib/permissions/roles";
import { requirePageContext } from "@/lib/tenant/page";
import { taskListQuery } from "@/lib/validations/work";
import { memberOptions, projectOptions } from "@/services/project.service";
import { listTasks, listTasksPage, TASK_LIST_LIMIT } from "@/services/task.service";

export const metadata: Metadata = { title: "Görevler" };

export default function TasksPage({ searchParams }: PageProps<"/gorevler">) {
  return (
    <>
      <PageHeader title="Görevler" description="Size atanan, oluşturduğunuz ve projelerinizdeki görevler." />
      <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
        <Tasks searchParams={searchParams} />
      </Suspense>
    </>
  );
}

const str = (v: string | string[] | undefined) => (typeof v === "string" && v ? v : undefined);

async function Tasks({ searchParams }: { searchParams: PageProps<"/gorevler">["searchParams"] }) {
  const ctx = await requirePageContext();
  const sp = await searchParams;
  const view = str(sp.gorunum) === "kanban" ? "kanban" : "list";

  // Geçersiz filtre değerleri sessizce yok sayılır.
  const parsed = taskListQuery.safeParse({
    scope: str(sp.kapsam),
    status: view === "list" ? str(sp.durum) : undefined,
    priority: str(sp.oncelik),
    projectId: str(sp.proje),
    assigneeId: str(sp.sorumlu),
    q: str(sp.ara),
    due: str(sp.teslim),
    sort: str(sp.sirala),
    page: str(sp.sayfa),
  });
  const query = parsed.success ? parsed.data : {};

  // Liste görünümü sayfalıdır (sunucuda sıralanır); kanban tüm sütunları tek seferde gösterir (en fazla TASK_LIST_LIMIT).
  const [result, projects, members] = await Promise.all([
    view === "list" ? listTasksPage(ctx, query) : listTasks(ctx, query).then((items) => ({ items, total: items.length, page: 1, pageCount: 1, pageSize: items.length })),
    projectOptions(ctx),
    memberOptions(ctx),
  ]);

  return (
    <TasksView
      initialTasks={result.items}
      pagination={view === "list" ? result : undefined}
      truncated={view === "kanban" && result.items.length >= TASK_LIST_LIMIT}
      view={view}
      openTaskId={str(sp.gorev) ?? null}
      ctx={{ currentUserId: ctx.userId, canAssign: can(ctx.role, "task:assign"), members, projects }}
    />
  );
}
