import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { WorkLogsView } from "@/components/worklogs/worklogs-view";
import { can } from "@/lib/permissions/roles";
import { requirePageContext } from "@/lib/tenant/page";
import { workLogListQuery } from "@/lib/validations/work";
import { aiAccess } from "@/services/ai/access";
import { memberOptions, projectOptions } from "@/services/project.service";
import { listWorkLogsPage, workLogCategories } from "@/services/worklog.service";

export const metadata: Metadata = { title: "İş Kayıtlarım" };

export default function WorkLogsPage({ searchParams }: PageProps<"/is-kayitlari">) {
  return (
    <>
      <PageHeader title="İş Kayıtlarım" description="Günlük çalışmalarınızın kişisel kaydı. Kayıtlarınızı yalnızca siz görürsünüz." />
      <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
        <WorkLogs searchParams={searchParams} />
      </Suspense>
    </>
  );
}

const str = (v: string | string[] | undefined) => (typeof v === "string" && v ? v : undefined);

async function WorkLogs({ searchParams }: { searchParams: PageProps<"/is-kayitlari">["searchParams"] }) {
  const ctx = await requirePageContext();
  const sp = await searchParams;
  const parsed = workLogListQuery.safeParse({
    projectId: str(sp.proje),
    from: str(sp.baslangic),
    to: str(sp.bitis),
    q: str(sp.ara),
    category: str(sp.kategori),
    page: str(sp.sayfa),
  });
  const [result, projects, members, categories, ai] = await Promise.all([
    listWorkLogsPage(ctx, parsed.success ? parsed.data : {}),
    projectOptions(ctx),
    memberOptions(ctx),
    workLogCategories(ctx),
    aiAccess(ctx),
  ]);
  return (
    <WorkLogsView
      logs={result.items}
      pagination={result}
      categories={categories}
      ai={ai}
      taskCtx={{ currentUserId: ctx.userId, canAssign: can(ctx.role, "task:assign"), members, projects }}
    />
  );
}
