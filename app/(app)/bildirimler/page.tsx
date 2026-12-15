import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { NotificationList } from "@/components/notifications/notification-list";
import { Skeleton } from "@/components/ui/skeleton";
import { requirePageContext } from "@/lib/tenant/page";

export const metadata: Metadata = { title: "Bildirimler" };

export default function NotificationsPage() {
  return (
    <>
      <PageHeader title="Bildirimler" description="Size gönderilen tüm uygulama içi bildirimler." />
      <Suspense fallback={<Skeleton className="h-64 rounded-xl" />}>
        <Guard />
      </Suspense>
    </>
  );
}

/** Oturum ve şirket doğrulaması; liste verisi istemcide API'den yüklenir. */
async function Guard() {
  await requirePageContext();
  return <NotificationList />;
}
