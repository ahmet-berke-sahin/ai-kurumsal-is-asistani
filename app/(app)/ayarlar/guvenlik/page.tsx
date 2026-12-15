import type { Metadata } from "next";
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
  await requirePageSession();
  return <SecuritySettings />;
}
