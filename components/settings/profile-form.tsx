"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { FormField, fieldErrors } from "@/components/forms/form-field";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api/client";
import { updateProfileSchema } from "@/lib/validations/account";

export function ProfileForm({ name, jobTitle, email }: { name: string; jobTitle: string | null; email: string }) {
  const router = useRouter();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const parsed = updateProfileSchema.safeParse({ name: data.get("name"), jobTitle: data.get("jobTitle") });
    if (!parsed.success) return setErrors(fieldErrors(parsed.error.issues));
    setErrors({});
    setPending(true);
    try {
      await api("/api/me", { method: "PATCH", body: parsed.data });
      toast.success("Profiliniz güncellendi.");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Profil güncellenemedi.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="name" label="Ad soyad" defaultValue={name} autoComplete="name" error={errors.name} disabled={pending} />
        <FormField id="jobTitle" label="Unvan" defaultValue={jobTitle ?? ""} placeholder="ör. Yazılım Geliştirici" autoComplete="organization-title" error={errors.jobTitle} disabled={pending} />
      </div>
      <FormField
        id="email"
        label="E-posta"
        value={email}
        readOnly
        disabled
        hint="E-posta değişikliği, doğrulama e-postası altyapısı eklendiğinde etkinleşecek."
      />
      <div>
        <Button type="submit" disabled={pending}>
          {pending && <Loader2 className="animate-spin" />}
          Değişiklikleri kaydet
        </Button>
      </div>
    </form>
  );
}
