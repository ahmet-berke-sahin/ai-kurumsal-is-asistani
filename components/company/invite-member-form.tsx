"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Check, Copy, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api } from "@/lib/api/client";
import { ROLE_LABELS, ROLES, type Role } from "@/lib/permissions/roles";
import { createInvitationSchema } from "@/lib/validations/company";

/**
 * Davet oluşturma. E-posta gönderim altyapısı henüz olmadığından, oluşan
 * bağlantı yöneticiye gösterilir ve kopyalanarak paylaşılır. Davet edilen kişi
 * zaten kayıtlıysa uygulama içi bildirim de alır.
 */
export function InviteMemberForm() {
  const router = useRouter();
  const [role, setRole] = useState<Role>("EMPLOYEE");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const parsed = createInvitationSchema.safeParse({ email: new FormData(form).get("email"), role });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Geçersiz veri.");
      return;
    }
    setError(null);
    setPending(true);
    try {
      const result = await api<{ inviteUrl: string }>("/api/companies/current/invitations", { body: parsed.data });
      setInviteUrl(result.inviteUrl);
      setCopied(false);
      form.reset();
      toast.success("Davet oluşturuldu.");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Davet oluşturulamadı.");
    } finally {
      setPending(false);
    }
  }

  async function copy() {
    if (!inviteUrl) return;
    await navigator.clipboard.writeText(inviteUrl);
    setCopied(true);
  }

  return (
    <div className="grid gap-4">
      <form onSubmit={onSubmit} noValidate className="grid gap-3 sm:grid-cols-[1fr_12rem_auto] sm:items-end">
        <div className="grid gap-1.5">
          <Label htmlFor="invite-email">E-posta</Label>
          <Input id="invite-email" name="email" type="email" placeholder="calisan@sirket.com" aria-invalid={Boolean(error)} disabled={pending} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="invite-role">Rol</Label>
          <Select value={role} onValueChange={(v) => setRole(v as Role)} disabled={pending}>
            <SelectTrigger id="invite-role" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ROLES.map((r) => (
                <SelectItem key={r} value={r}>
                  {ROLE_LABELS[r]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button type="submit" disabled={pending}>
          {pending && <Loader2 className="animate-spin" />}
          Davet oluştur
        </Button>
      </form>
      {error && <p className="-mt-2 text-xs text-destructive">{error}</p>}

      {inviteUrl && (
        <div className="rounded-lg border border-brand/30 bg-accent/50 p-3">
          <p className="text-xs font-medium text-accent-foreground">
            Davet bağlantısı (yalnızca şimdi gösterilir, 7 gün geçerlidir):
          </p>
          <div className="mt-2 flex gap-2">
            <Input readOnly value={inviteUrl} className="bg-card font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
            <Button type="button" variant="secondary" onClick={copy} aria-label="Bağlantıyı kopyala">
              {copied ? <Check /> : <Copy />}
              {copied ? "Kopyalandı" : "Kopyala"}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
