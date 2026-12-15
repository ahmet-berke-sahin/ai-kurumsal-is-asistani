"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormField, fieldErrors } from "@/components/forms/form-field";
import { authErrorMessage, signUp } from "@/lib/auth/auth-client";
import { safeRedirectPath, signUpSchema } from "@/lib/validations/auth";

export function SignUpForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  // Kayıttan sonra: davet bağlantısından geldiyse oraya, değilse şirket kurulumuna.
  const next = safeRedirectPath(searchParams.get("next"), "/baslangic");

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const parsed = signUpSchema.safeParse(Object.fromEntries(new FormData(event.currentTarget)));
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error.issues));
      return;
    }
    setErrors({});
    setPending(true);

    const { error } = await signUp.email({
      name: parsed.data.name,
      email: parsed.data.email,
      password: parsed.data.password,
    });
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
      <FormField id="name" label="Ad soyad" autoComplete="name" error={errors.name} disabled={pending} />
      <FormField
        id="email"
        label="İş e-postası"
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
        autoComplete="new-password"
        hint="En az 8 karakter; harf ve rakam içermeli."
        error={errors.password}
        disabled={pending}
      />
      <FormField
        id="passwordConfirm"
        label="Parola (tekrar)"
        type="password"
        autoComplete="new-password"
        error={errors.passwordConfirm}
        disabled={pending}
      />
      <Button type="submit" className="mt-2 w-full" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />}
        Hesap oluştur
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        Zaten hesabınız var mı?{" "}
        <Link
          href={next === "/baslangic" ? "/giris" : `/giris?next=${encodeURIComponent(next)}`}
          className="font-medium text-foreground underline-offset-4 hover:underline"
        >
          Giriş yapın
        </Link>
      </p>
    </form>
  );
}
