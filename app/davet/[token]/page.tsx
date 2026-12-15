import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Building2, XCircle } from "lucide-react";
import { BrandMark } from "@/components/brand/brand-mark";
import { AcceptInvitationButton } from "@/components/company/accept-invitation-button";
import { FormSkeleton } from "@/components/feedback/form-skeleton";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getSession } from "@/lib/auth/session";
import { AppError } from "@/lib/errors";
import { ROLE_LABELS } from "@/lib/permissions/roles";
import { invitationTokenSchema } from "@/lib/validations/company";
import { getInvitationPreview } from "@/services/company.service";

export const metadata: Metadata = { title: "Şirket daveti" };

export default function InvitationPage({ params }: PageProps<"/davet/[token]">) {
  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-8 bg-background px-6 py-12">
      <BrandMark />
      <Card className="w-full max-w-md">
        <Suspense
          fallback={
            <CardContent className="py-8">
              <FormSkeleton fields={1} />
            </CardContent>
          }
        >
          <InvitationContent params={params} />
        </Suspense>
      </Card>
    </div>
  );
}

async function InvitationContent({ params }: { params: Promise<{ token: string }> }) {
  const { token: raw } = await params;
  const parsed = invitationTokenSchema.safeParse(raw);

  let preview: Awaited<ReturnType<typeof getInvitationPreview>> | null = null;
  let errorMessage = "Davet bağlantısı geçersiz.";
  if (parsed.success) {
    try {
      preview = await getInvitationPreview(parsed.data);
    } catch (error) {
      if (error instanceof AppError) errorMessage = error.message;
      else throw error;
    }
  }

  if (!preview || !parsed.success) {
    return (
      <>
        <CardHeader className="items-center text-center">
          <XCircle className="size-10 text-destructive" />
          <CardTitle className="mt-2">Davet kullanılamıyor</CardTitle>
          <CardDescription>{errorMessage}</CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild variant="secondary" className="w-full">
            <Link href="/giris">Giriş sayfasına dön</Link>
          </Button>
        </CardContent>
      </>
    );
  }

  const session = await getSession();
  const next = encodeURIComponent(`/davet/${parsed.data}`);

  return (
    <>
      <CardHeader className="items-center text-center">
        <span className="grid size-12 place-items-center rounded-xl bg-accent text-accent-foreground">
          <Building2 className="size-6" />
        </span>
        <CardTitle className="mt-2 text-xl">{preview.companyName}</CardTitle>
        <CardDescription>
          {preview.invitedBy ? `${preview.invitedBy} sizi` : "Siz"} <strong>{ROLE_LABELS[preview.role]}</strong>{" "}
          rolüyle bu şirkete davet {preview.invitedBy ? "etti" : "edildiniz"}.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        <p className="text-center text-xs text-muted-foreground">
          Davet adresi: {preview.email} · Son geçerlilik:{" "}
          {preview.expiresAt.toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" })}
        </p>
        {session ? (
          <>
            <AcceptInvitationButton token={parsed.data} />
            <p className="text-center text-xs text-muted-foreground">
              {session.user.email} olarak giriş yaptınız.
            </p>
          </>
        ) : (
          <div className="grid gap-2">
            <Button asChild>
              <Link href={`/kayit?next=${next}`}>Hesap oluştur ve katıl</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href={`/giris?next=${next}`}>Zaten hesabım var — giriş yap</Link>
            </Button>
          </div>
        )}
      </CardContent>
    </>
  );
}
