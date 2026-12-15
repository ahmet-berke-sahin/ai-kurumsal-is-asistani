import type { Metadata } from "next";
import { Suspense } from "react";
import { RedirectIfAuthenticated } from "@/components/auth/redirect-if-authenticated";
import { SignInForm } from "@/components/auth/sign-in-form";
import { FormSkeleton } from "@/components/feedback/form-skeleton";

export const metadata: Metadata = { title: "Giriş yap" };

export default function SignInPage() {
  return (
    <>
      <Suspense>
        <RedirectIfAuthenticated />
      </Suspense>
      <div className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight">Tekrar hoş geldiniz</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">Çalışma alanınıza erişmek için giriş yapın.</p>
      </div>
      <Suspense fallback={<FormSkeleton fields={2} />}>
        <SignInForm />
      </Suspense>
    </>
  );
}
