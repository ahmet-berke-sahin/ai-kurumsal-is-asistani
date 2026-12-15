import type { Metadata } from "next";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/feedback/form-skeleton";
import { NotificationPreferencesForm } from "@/components/settings/notification-preferences-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { can } from "@/lib/permissions/roles";
import { requirePageContext } from "@/lib/tenant/page";
import { getPreferences } from "@/services/notification.service";

export const metadata: Metadata = { title: "Bildirim tercihleri" };

export default function NotificationSettingsPage() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Bildirim tercihleri</CardTitle>
        <CardDescription>
          Hangi uygulama içi bildirimleri almak istediğinizi seçin. Şirket davetleri ve sistem bildirimleri her zaman gönderilir.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Suspense fallback={<FormSkeleton />}>
          <Preferences />
        </Suspense>
      </CardContent>
    </Card>
  );
}

async function Preferences() {
  const ctx = await requirePageContext();
  const prefs = await getPreferences(ctx.userId);
  return <NotificationPreferencesForm initial={prefs} isAdmin={can(ctx.role, "ai:budget-manage")} />;
}
