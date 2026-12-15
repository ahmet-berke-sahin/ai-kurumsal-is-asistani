"use client";

import { useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { FormField, fieldErrors } from "@/components/forms/form-field";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { api, ApiError } from "@/lib/api/client";
import { changePasswordSchema } from "@/lib/validations/account";

export function PasswordForm({ onChanged }: { onChanged?: () => void }) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [revoke, setRevoke] = useState(true);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const parsed = changePasswordSchema.safeParse({
      currentPassword: data.get("currentPassword"),
      newPassword: data.get("newPassword"),
      newPasswordConfirm: data.get("newPasswordConfirm"),
      revokeOtherSessions: revoke,
    });
    if (!parsed.success) return setErrors(fieldErrors(parsed.error.issues));
    setErrors({});
    setPending(true);
    try {
      await api("/api/me/password", { body: parsed.data });
      form.reset();
      toast.success(revoke ? "Parolanız değiştirildi ve diğer oturumlar kapatıldı." : "Parolanız değiştirildi.");
      onChanged?.();
    } catch (err) {
      if (err instanceof ApiError && Array.isArray(err.details)) {
        setErrors(fieldErrors((err.details as { path: string; message: string }[]).map((d) => ({ path: [d.path], message: d.message }))));
      }
      toast.error(err instanceof Error ? err.message : "Parola değiştirilemedi.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="grid max-w-md gap-4">
      <FormField id="currentPassword" label="Mevcut parola" type="password" autoComplete="current-password" error={errors.currentPassword} disabled={pending} />
      <FormField id="newPassword" label="Yeni parola" type="password" autoComplete="new-password" hint="En az 8 karakter; en az bir harf ve bir rakam." error={errors.newPassword} disabled={pending} />
      <FormField id="newPasswordConfirm" label="Yeni parola (tekrar)" type="password" autoComplete="new-password" error={errors.newPasswordConfirm} disabled={pending} />
      <div className="flex items-center gap-3">
        <Switch id="revokeOtherSessions" checked={revoke} onCheckedChange={setRevoke} disabled={pending} />
        <Label htmlFor="revokeOtherSessions" className="font-normal">Diğer cihazlardaki oturumları kapat</Label>
      </div>
      <div>
        <Button type="submit" disabled={pending}>
          {pending && <Loader2 className="animate-spin" />}
          Parolayı değiştir
        </Button>
      </div>
    </form>
  );
}
