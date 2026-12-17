"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormField, fieldErrors } from "@/components/forms/form-field";
import { authErrorMessage, signIn } from "@/lib/auth/auth-client";
import { safeRedirectPath, signInSchema } from "@/lib/validations/auth";

/** `allowSignUp`: herkese açık demoda yeni kayıt kapalıdır, bağlantı gösterilmez. */
export function SignInForm({ allowSignUp = true }: { allowSignUp?: boolean }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = safeRedirectPath(searchParams.get("next"));

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const form = new FormData(event.currentTarget);
    const parsed = signInSchema.safeParse(Object.fromEntries(form));
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error.issues));
      return;
    }
    setErrors({});
    setPending(true);

    const { error } = await signIn.email({ email: parsed.data.email, password: parsed.data.password });
    if (error) {
      setFormError(authErrorMessage(error));
      setPending(false);
      return;
    }
    router.replace(next);
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      {formError && (
        <Alert variant="destructive">
          <AlertCircle />
          <AlertDescription>{formError}</AlertDescription>
        </Alert>
      )}
      <FormField
        id="email"
        label="E-posta"
        type="email"
        autoComplete="email"
        placeholder="ad.soyad@sirket.com"
        error={errors.email}
        disabled={pending}
      />
      <FormField
        id="password"
        label="Parola"
        type="password"
        autoComplete="current-password"
        error={errors.password}
        disabled={pending}
      />
      <Button type="submit" className="mt-2 w-full" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />}
        Giriş yap
      </Button>
      {allowSignUp && (
      <p className="text-center text-sm text-muted-foreground">
        Hesabınız yok mu?{" "}
        <Link
          href={next === "/genel-bakis" ? "/kayit" : `/kayit?next=${encodeURIComponent(next)}`}
          className="font-medium text-foreground underline-offset-4 hover:underline"
        >
          Kayıt olun
        </Link>
      </p>
      )}
    </form>
  );
}
