import { cache, Suspense } from "react";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { PageTitle } from "@/components/layout/page-title";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { Separator } from "@/components/ui/separator";
import {
  Sidebar,
  SidebarContent,
  SidebarHeader,
  SidebarInset,
  SidebarMenuSkeleton,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { isDemoMode } from "@/lib/demo/guard";
import { requirePageContext } from "@/lib/tenant/page";
import { listUserCompanies } from "@/services/company.service";
import { countUnread } from "@/services/notification.service";
import { ensureUserReminders } from "@/services/reminder.service";

/**
 * Okunmamış bildirim sayısı. Önce kullanıcının zamanlanmış hatırlatmaları üretilir (en fazla 10 dakikada bir;
 * zamanlayıcı olmayan ortamlarda da çalışsın diye). `cache` ile aynı istekte menü ve zil tek sorgu paylaşır.
 */
const unreadCount = cache(async (userId: string, companyId: string | null) => {
  await ensureUserReminders(userId, companyId);
  return countUnread(userId, companyId);
});

/**
 * Oturum gerektiren uygulama alanının kabuğu: sol menü + üst bar + içerik.
 *
 * Kullanıcıya özel kısımlar (menü, bildirim sayısı) <Suspense> içinde çalışır;
 * sayfanın statik iskeleti anında gösterilir, kişisel veriler akış (streaming) ile gelir.
 * Yetki kontrolü burada değil, her sayfanın kendi `requirePageContext()` çağrısında yapılır.
 */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <SidebarProvider>
      <Suspense fallback={<SidebarFallback />}>
        <SidebarSession />
      </Suspense>
      <SidebarInset className="min-w-0">
        {isDemoMode() && (
          <p className="border-b border-brand/20 bg-brand/5 px-4 py-1.5 text-center text-xs text-foreground/80">
            <strong className="font-semibold">Demo ortamı</strong> · Veriler her gece sıfırlanır (saat 03:00, TSİ) · Lütfen gerçek kişisel bilgi girmeyin
          </p>
        )}
        <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-2 border-b bg-background/85 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/70">
          <SidebarTrigger className="-ml-1" aria-label="Menüyü aç/kapat" />
          <Separator orientation="vertical" className="mr-1 data-[orientation=vertical]:h-4" />
          {/* usePathname dinamik rotalarda (ör. /toplantilar/[id]) çalışma anında belli olur → Suspense gerekir. */}
          <Suspense fallback={<Skeleton className="h-4 w-28" />}>
            <PageTitle />
          </Suspense>
          <div className="ml-auto flex items-center gap-1">
            <Suspense fallback={<Skeleton className="size-8 rounded-md" />}>
              <HeaderBell />
            </Suspense>
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
      </SidebarInset>
    </SidebarProvider>
  );
}

async function SidebarSession() {
  const ctx = await requirePageContext();
  const [companies, unread] = await Promise.all([
    listUserCompanies(ctx.userId),
    unreadCount(ctx.userId, ctx.companyId),
  ]);
  return (
    <AppSidebar
      role={ctx.role}
      user={ctx.user}
      companies={companies}
      activeCompanyId={ctx.companyId}
      unreadNotifications={unread}
    />
  );
}

async function HeaderBell() {
  const ctx = await requirePageContext();
  return <NotificationBell unread={await unreadCount(ctx.userId, ctx.companyId)} />;
}

function SidebarFallback() {
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <Skeleton className="h-12 w-full bg-sidebar-accent" />
      </SidebarHeader>
      <SidebarContent className="px-2">
        {Array.from({ length: 8 }).map((_, i) => (
          <SidebarMenuSkeleton key={i} showIcon />
        ))}
      </SidebarContent>
    </Sidebar>
  );
}
