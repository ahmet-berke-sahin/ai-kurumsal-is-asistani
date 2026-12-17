import type { Metadata } from "next";
import { Suspense } from "react";
import { RedirectIfAuthenticated } from "@/components/auth/redirect-if-authenticated";
import { SignInForm } from "@/components/auth/sign-in-form";
import { DemoSignIn } from "@/components/demo/demo-sign-in";
import { FormSkeleton } from "@/components/feedback/form-skeleton";
import { DEMO_LOGINS } from "@/lib/demo/accounts";
import { isDemoMode } from "@/lib/demo/guard";

export const metadata: Metadata = { title: "Giriş yap" };

export default function SignInPage() {
  const demo = isDemoMode();
  // Düğmelere yalnızca etiket ve açıklama gider; e-posta ve parola sunucuda kalır.
  const logins = Object.fromEntries(Object.entries(DEMO_LOGINS).map(([k, v]) => [k, { label: v.label, description: v.description }])) as Record<
    keyof typeof DEMO_LOGINS,
    { label: string; description: string }
  >;
  return (
    <>
      <Suspense>
        <RedirectIfAuthenticated />
      </Suspense>
      <div className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight">{demo ? "Hoş geldiniz" : "Tekrar hoş geldiniz"}</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          {demo ? "Yapay zekâ destekli kurumsal iş asistanının tanıtım sürümü." : "Çalışma alanınıza erişmek için giriş yapın."}
        </p>
      </div>
      {demo && (
        <>
          <DemoSignIn logins={logins} />
          <div className="my-6 flex items-center gap-3 text-xs text-muted-foreground">
            <span className="h-px flex-1 bg-border" />
            veya e-posta ile giriş
            <span className="h-px flex-1 bg-border" />
          </div>
        </>
      )}
      <Suspense fallback={<FormSkeleton fields={2} />}>
        <SignInForm allowSignUp={!demo} />
      </Suspense>
    </>
  );
}
