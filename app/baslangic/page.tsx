import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight } from "lucide-react";
import { BrandMark } from "@/components/brand/brand-mark";
import { CreateCompanyForm } from "@/components/company/create-company-form";
import { JoinWithLink } from "@/components/company/join-with-link";
import { PendingInvitations } from "@/components/company/pending-invitations";
import { DemoLock } from "@/components/demo/demo-lock";
import { FormSkeleton } from "@/components/feedback/form-skeleton";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { isDemoLockedUser } from "@/lib/demo/guard";
import { requirePageSession } from "@/lib/tenant/page";
import { listMyInvitations, listUserCompanies } from "@/services/company.service";

export const metadata: Metadata = { title: "Başlangıç" };

export default function OnboardingPage() {
  return (
    <div className="min-h-svh bg-background">
      <header className="flex items-center justify-between border-b bg-card px-6 py-3">
        <BrandMark />
        <SignOutButton />
      </header>
      <main className="mx-auto max-w-4xl px-6 py-12">
        <Suspense fallback={<FormSkeleton fields={3} />}>
          <OnboardingContent />
        </Suspense>
      </main>
    </div>
  );
}

async function OnboardingContent() {
  const session = await requirePageSession();
  const [companies, invitations, locked] = await Promise.all([
    listUserCompanies(session.user.id),
    listMyInvitations(session.user),
    isDemoLockedUser(session.user.id),
  ]);
  const firstName = session.user.name.split(" ")[0];

  return (
    <>
      <div className="mb-10">
        <h1 className="text-2xl font-semibold tracking-tight">Hoş geldiniz, {firstName}</h1>
        <p className="mt-1.5 text-muted-foreground">
          Başlamak için yeni bir şirket çalışma alanı oluşturun veya ekibinizin davetine katılın.
        </p>
        {companies.length > 0 && (
          <Link
            href="/genel-bakis"
            className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-brand hover:underline"
          >
            Mevcut çalışma alanınıza dönün ({companies.map((c) => c.name).join(", ")})
            <ArrowRight className="size-4" />
          </Link>
        )}
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Yeni şirket oluştur</CardTitle>
            <CardDescription>Şirketin yöneticisi (Admin) siz olursunuz ve ekibinizi davet edebilirsiniz.</CardDescription>
          </CardHeader>
          <CardContent>
            <DemoLock locked={locked} message="Demo hesabıyla yeni şirket oluşturulamaz; Nova Teknoloji demo şirketini kullanın.">
              <CreateCompanyForm />
            </DemoLock>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Bir şirkete katıl</CardTitle>
            <CardDescription>
              Size gönderilen davetleri burada görürsünüz. Davetler <strong>{session.user.email}</strong> adresine
              gönderilmiş olmalıdır.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-6">
            {invitations.length > 0 ? (
              <PendingInvitations invitations={invitations} />
            ) : (
              <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">
                Şu anda bekleyen davetiniz yok.
              </p>
            )}
            <JoinWithLink />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
