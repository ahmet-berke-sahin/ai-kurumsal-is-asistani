import type { Metadata } from "next";
import { Suspense } from "react";
import { RedirectIfAuthenticated } from "@/components/auth/redirect-if-authenticated";
import { SignUpForm } from "@/components/auth/sign-up-form";
import Link from "next/link";
import { FormSkeleton } from "@/components/feedback/form-skeleton";
import { Button } from "@/components/ui/button";
import { isDemoMode } from "@/lib/demo/guard";

export const metadata: Metadata = { title: "Kayıt ol" };

export default function SignUpPage() {
  if (isDemoMode()) {
    // Herkese açık demoda ziyaretçi verisi toplanmaz; Better Auth tarafında da kayıt kapalıdır (disableSignUp).
    return (
      <div className="grid gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">Demo ortamında kayıt kapalı</h1>
        <p className="text-sm text-muted-foreground">
          Bu, herkese açık bir tanıtım sürümüdür. Yeni hesap açmak yerine hazır demo hesaplarından biriyle uygulamayı deneyebilirsiniz.
        </p>
        <Button asChild>
          <Link href="/giris">Demo hesaplarına git</Link>
        </Button>
      </div>
    );
  }
  return (
    <>
      <Suspense>
        <RedirectIfAuthenticated />
      </Suspense>
      <div className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight">Hesabınızı oluşturun</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Birkaç saniye içinde şirketinizi kurun veya ekibinize katılın.
        </p>
      </div>
      <Suspense fallback={<FormSkeleton fields={4} />}>
        <SignUpForm />
      </Suspense>
    </>
  );
}
