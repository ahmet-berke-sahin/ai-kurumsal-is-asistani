import type { Metadata } from "next";
import { isDemoLockedUser } from "@/lib/demo/guard";
import { DemoLock } from "@/components/demo/demo-lock";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/feedback/form-skeleton";
import { SecuritySettings } from "@/components/settings/security-settings";
import { requirePageSession } from "@/lib/tenant/page";

export const metadata: Metadata = { title: "Güvenlik" };

export default function SecurityPage() {
  return (
    <Suspense fallback={<FormSkeleton />}>
      <Guard />
    </Suspense>
  );
}

async function Guard() {
  const session = await requirePageSession();
  const locked = await isDemoLockedUser(session.user.id);
  return (
    <DemoLock locked={locked} message="Demo hesabının parolası değiştirilemez ve başka ziyaretçilerin oturumları kapatılamaz.">
      <SecuritySettings />
    </DemoLock>
  );
}
