import type { Metadata } from "next";
import { Suspense } from "react";
import { RedirectIfAuthenticated } from "@/components/auth/redirect-if-authenticated";
import { SignUpForm } from "@/components/auth/sign-up-form";
import { FormSkeleton } from "@/components/feedback/form-skeleton";

export const metadata: Metadata = { title: "Kayıt ol" };

export default function SignUpPage() {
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
