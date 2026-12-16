import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BarChart3, Plus, Sparkles } from "lucide-react";
import { EmptyState } from "@/components/feedback/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { ReportFormDialog } from "@/components/reports/report-form-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { fmt } from "@/lib/format";
import { requirePageContext } from "@/lib/tenant/page";
import { REPORT_TYPE_LABELS, type ReportTypeKey } from "@/lib/validations/report";
import { projectOptions } from "@/services/project.service";
import { listReports, reportSubjects } from "@/services/report.service";

export const metadata: Metadata = { title: "Raporlar" };

export default function ReportsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
      <Reports />
    </Suspense>
  );
}

async function Reports() {
  const ctx = await requirePageContext("report:own");
  const [reports, projects, subjects] = await Promise.all([listReports(ctx), projectOptions(ctx), reportSubjects(ctx)]);
  const createButton = <ReportFormDialog role={ctx.role} projects={projects} members={subjects.members} teams={subjects.teams} trigger={<Button><Plus />Yeni rapor</Button>} />;
  return (
    <>
      <PageHeader title="Raporlar" description="Gerçek kayıtlardan hesaplanan çalışma raporları. Oluşturduğunuz raporları yalnızca siz görürsünüz." actions={createButton} />
      {reports.length === 0 ? (
        <EmptyState icon={BarChart3} title="Henüz rapor oluşturmadınız" description="Günlük, haftalık veya aylık çalışma raporu oluşturun; isterseniz yapay zekâya yorum yazdırın." action={createButton} />
      ) : (
        <Card className="gap-0 divide-y py-0">
          {reports.map((r) => (
            <Link key={r.id} href={`/raporlar/${r.id}`} className="flex flex-col gap-1 px-5 py-3.5 transition-colors hover:bg-muted/50 sm:flex-row sm:items-center sm:gap-4">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{r.title}</p>
                <p className="text-xs text-muted-foreground">Oluşturuldu: {fmt.dateTime(r.createdAt)}</p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {r.aiNarrative && <Badge variant="secondary" className="gap-1 font-normal"><Sparkles className="size-3" />AI yorumu</Badge>}
                <Badge variant="outline" className="font-normal">{REPORT_TYPE_LABELS[r.type as ReportTypeKey] ?? r.type}</Badge>
              </div>
            </Link>
          ))}
        </Card>
      )}
    </>
  );
}
