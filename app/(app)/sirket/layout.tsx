import { Suspense } from "react";
import { CompanyNav } from "@/components/company/company-nav";
import { PageHeader } from "@/components/layout/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { requirePageContext } from "@/lib/tenant/page";

export default function CompanyLayout({ children }: LayoutProps<"/sirket">) {
  return (
    <>
      <PageHeader title="Şirket" description="Çalışanlar, ekipler, roller ve şirket ayarları." />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-10">
        <Suspense fallback={<Skeleton className="h-9 rounded-md lg:h-56" />}>
          <CompanyNavForRole />
        </Suspense>
        <div className="grid min-w-0 grid-cols-1 content-start gap-6">{children}</div>
      </div>
    </>
  );
}

async function CompanyNavForRole() {
  const ctx = await requirePageContext();
  return <CompanyNav role={ctx.role} />;
}
