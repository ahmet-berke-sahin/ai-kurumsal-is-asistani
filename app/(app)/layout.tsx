import Link from "next/link";
import { Suspense } from "react";
import { BrandMark } from "@/components/brand/brand-mark";
import { CompanySwitcher } from "@/components/company/company-switcher";
import { UserMenu } from "@/components/layout/user-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { can } from "@/lib/permissions/roles";
import { requirePageContext } from "@/lib/tenant/page";
import { listUserCompanies } from "@/services/company.service";

/**
 * Oturum gerektiren uygulama alanının kabuğu.
 * (Aşama 2'de sol navigasyon menüsü ve tam dashboard düzeni eklenecek.)
 *
 * Kullanıcıya özel kısım <Suspense> içinde çalışır; böylece sayfanın statik
 * iskeleti anında gösterilir, oturum bilgisi akış (streaming) ile gelir.
 */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-svh flex-col bg-background">
      <header className="sticky top-0 z-20 flex h-14 items-center gap-4 border-b bg-card/90 px-4 backdrop-blur sm:px-6">
        <Link href="/genel-bakis" aria-label="Genel bakış">
          <BrandMark showName={false} className="sm:hidden" />
          <BrandMark className="hidden sm:inline-flex" />
        </Link>
        <Suspense fallback={<HeaderSkeleton />}>
          <HeaderSession />
        </Suspense>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">{children}</main>
    </div>
  );
}

async function HeaderSession() {
  const ctx = await requirePageContext();
  const companies = await listUserCompanies(ctx.userId);

  return (
    <>
      <CompanySwitcher companies={companies} activeId={ctx.companyId} />
      <nav className="ml-2 hidden items-center gap-1 text-sm md:flex">
        <Link href="/genel-bakis" className="rounded-md px-3 py-1.5 text-muted-foreground hover:bg-muted hover:text-foreground">
          Genel Bakış
        </Link>
        {can(ctx.role, "member:read") && (
          <Link
            href="/sirket/calisanlar"
            className="rounded-md px-3 py-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            Çalışanlar
          </Link>
        )}
      </nav>
      <div className="ml-auto">
        <UserMenu user={ctx.user} />
      </div>
    </>
  );
}

function HeaderSkeleton() {
  return (
    <>
      <Skeleton className="h-8 w-44" />
      <Skeleton className="ml-auto size-8 rounded-full" />
    </>
  );
}
