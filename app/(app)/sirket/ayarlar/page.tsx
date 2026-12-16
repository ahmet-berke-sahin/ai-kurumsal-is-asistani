import type { Metadata } from "next";
import { Suspense } from "react";
import { CompanyLogoUploader, CompanySettingsForm } from "@/components/company/company-settings";
import { FormSkeleton } from "@/components/feedback/form-skeleton";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { fmt } from "@/lib/format";
import { requirePageContext } from "@/lib/tenant/page";
import { getCompany } from "@/services/company.service";

export const metadata: Metadata = { title: "Şirket ayarları" };

export default function CompanySettingsPage() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Şirket bilgileri</CardTitle>
        <CardDescription>Çalışanlarınızın uygulamada göreceği şirket adı, açıklaması ve logosu.</CardDescription>
      </CardHeader>
      <CardContent>
        <Suspense fallback={<FormSkeleton />}>
          <CompanySettings />
        </Suspense>
      </CardContent>
    </Card>
  );
}

async function CompanySettings() {
  const ctx = await requirePageContext("company:update");
  const company = await getCompany(ctx);
  return (
    <div className="grid gap-6">
      <CompanyLogoUploader name={company.name} logoUrl={company.logoUrl} />
      <CompanySettingsForm name={company.name} description={company.description} />
      <p className="border-t pt-4 text-xs text-muted-foreground">
        Kuruluş: {fmt.dateOnlyShort(company.createdAt)} · {company._count.members} aktif çalışan · Kısa ad: {company.slug}
      </p>
    </div>
  );
}
