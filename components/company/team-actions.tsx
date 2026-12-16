"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { Crown, Loader2, MoreHorizontal, Pencil, Trash2, UserMinus, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { FormField, fieldErrors } from "@/components/forms/form-field";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmDelete } from "@/components/work/confirm-delete";
import { OptionSelect } from "@/components/work/option-select";
import { api } from "@/lib/api/client";
import { ROLE_LABELS, type Role } from "@/lib/permissions/roles";
import { createTeamSchema } from "@/lib/validations/company";

const LEAD_ROLES: Role[] = ["MANAGER", "ADMIN"];

function errorMessage(err: unknown, fallback: string) {
  return err instanceof Error ? err.message : fallback;
}

/** Ekip oluşturma / düzenleme penceresi (yalnızca ADMIN'e gösterilir). */
export function TeamFormDialog({ team, trigger }: { team?: { id: string; name: string; description: string | null }; trigger: ReactNode }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const parsed = createTeamSchema.safeParse({ name: data.get("team-name"), description: data.get("team-description") });
    if (!parsed.success) return setErrors(fieldErrors(parsed.error.issues));
    setErrors({});
    setPending(true);
    try {
      if (team) await api(`/api/teams/${team.id}`, { method: "PATCH", body: parsed.data });
      else await api("/api/teams", { body: parsed.data });
      toast.success(team ? "Ekip güncellendi." : "Ekip oluşturuldu.");
      setOpen(false);
      router.refresh();
    } catch (err) {
      toast.error(errorMessage(err, "Ekip kaydedilemedi."));
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) setErrors({}); }}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{team ? "Ekibi düzenle" : "Yeni ekip"}</DialogTitle>
          <DialogDescription>Ekip liderleri, ekip üyelerinin görevlerini görebilir ve ekip raporu oluşturabilir.</DialogDescription>
        </DialogHeader>
        <form id="team-form" onSubmit={onSubmit} noValidate className="grid gap-4">
          {/* Alan adları sayfadaki diğer formlarla çakışmasın diye önekli. */}
          <FormField id="team-name" label="Ekip adı" defaultValue={team?.name} error={errors.name} disabled={pending} maxLength={60} autoFocus />
          <div className="grid gap-1.5">
            <Label htmlFor="team-description">Açıklama</Label>
            <Textarea id="team-description" name="team-description" defaultValue={team?.description ?? ""} rows={3} maxLength={300} disabled={pending} />
            {errors.description && <p className="text-xs text-destructive">{errors.description}</p>}
          </div>
        </form>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={pending}>Vazgeç</Button>
          <Button type="submit" form="team-form" disabled={pending}>
            {pending && <Loader2 className="animate-spin" />}
            {team ? "Kaydet" : "Oluştur"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Ekip başlığındaki yönetim menüsü: düzenle, sil. */
export function TeamMenu({ team, projectCount }: { team: { id: string; name: string; description: string | null }; projectCount: number }) {
  const router = useRouter();
  return (
    <div className="flex items-center gap-1">
      <TeamFormDialog
        team={team}
        trigger={
          <Button variant="ghost" size="icon" className="size-8" aria-label={`${team.name} ekibini düzenle`}>
            <Pencil />
          </Button>
        }
      />
      <ConfirmDelete
        trigger={
          <Button variant="ghost" size="icon" className="size-8 text-muted-foreground hover:text-destructive" aria-label={`${team.name} ekibini sil`}>
            <Trash2 />
          </Button>
        }
        title={`"${team.name}" ekibi silinsin mi?`}
        description={
          projectCount > 0
            ? `Ekip kalıcı olarak silinir; bağlı ${projectCount} proje ve tüm görevleri korunur, yalnızca ekip bağlantıları kaldırılır. Çalışanlar şirketten çıkarılmaz.`
            : "Ekip kalıcı olarak silinir. Çalışanlar şirketten çıkarılmaz."
        }
        onConfirm={async () => {
          try {
            await api(`/api/teams/${team.id}`, { method: "DELETE" });
            toast.success("Ekip silindi.");
            router.refresh();
          } catch (err) {
            toast.error(errorMessage(err, "Ekip silinemedi."));
            throw err;
          }
        }}
      />
    </div>
  );
}

export type Candidate = { id: string; name: string; role: Role };

/** Ekibe çalışan ekleme penceresi. Aday listesi: ekipte olmayan aktif çalışanlar. */
export function AddTeamMemberDialog({ teamId, teamName, candidates }: { teamId: string; teamName: string; candidates: Candidate[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [memberId, setMemberId] = useState<string | null>(null);
  const [isLead, setIsLead] = useState(false);
  const [pending, setPending] = useState(false);
  const selected = candidates.find((c) => c.id === memberId);
  const canLead = selected ? LEAD_ROLES.includes(selected.role) : false;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!memberId) return toast.error("Çalışan seçin.");
    setPending(true);
    try {
      await api(`/api/teams/${teamId}/members`, { body: { memberId, isLead: canLead && isLead } });
      toast.success("Çalışan ekibe eklendi.");
      setOpen(false);
      router.refresh();
    } catch (err) {
      toast.error(errorMessage(err, "Çalışan eklenemedi."));
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) {
          setMemberId(null);
          setIsLead(false);
        }
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" disabled={candidates.length === 0} title={candidates.length === 0 ? "Eklenebilecek aktif çalışan yok" : undefined}>
          <UserPlus />
          Çalışan ekle
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{teamName} ekibine çalışan ekle</DialogTitle>
          <DialogDescription>Yalnızca şirketin aktif çalışanları eklenebilir.</DialogDescription>
        </DialogHeader>
        <form id={`add-member-${teamId}`} onSubmit={onSubmit} className="grid gap-4">
          <div className="grid gap-1.5">
            <Label htmlFor={`member-${teamId}`}>Çalışan</Label>
            <OptionSelect
              id={`member-${teamId}`}
              value={memberId}
              onChange={setMemberId}
              options={candidates.map((c) => ({ id: c.id, name: `${c.name} · ${ROLE_LABELS[c.role]}` }))}
              placeholder="Çalışan seçin"
              disabled={pending}
            />
          </div>
          <div className="flex items-start gap-2">
            <Checkbox id={`lead-${teamId}`} checked={canLead && isLead} onCheckedChange={(v) => setIsLead(v === true)} disabled={pending || !canLead} />
            <div className="grid gap-0.5">
              <Label htmlFor={`lead-${teamId}`} className={!canLead ? "text-muted-foreground" : undefined}>Ekip lideri yap</Label>
              <p className="text-xs text-muted-foreground">Yalnızca Ekip Yöneticisi veya Yönetici rolündeki çalışanlar ekip lideri olabilir.</p>
            </div>
          </div>
        </form>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={pending}>Vazgeç</Button>
          <Button type="submit" form={`add-member-${teamId}`} disabled={pending || !memberId}>
            {pending && <Loader2 className="animate-spin" />}
            Ekle
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Ekip üyesi satırındaki menü: liderlik ve ekipten çıkarma. */
export function TeamMemberMenu({ teamId, memberId, name, role, isLead }: { teamId: string; memberId: string; name: string; role: Role; isLead: boolean }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function run(request: () => Promise<unknown>, success: string) {
    setPending(true);
    try {
      await request();
      toast.success(success);
      router.refresh();
    } catch (err) {
      toast.error(errorMessage(err, "İşlem başarısız."));
    } finally {
      setPending(false);
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="size-8" aria-label={`${name} için ekip işlemleri`} disabled={pending}>
          {pending ? <Loader2 className="animate-spin" /> : <MoreHorizontal />}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        {isLead ? (
          <DropdownMenuItem onSelect={() => run(() => api(`/api/teams/${teamId}/members/${memberId}`, { method: "PATCH", body: { isLead: false } }), "Ekip liderliği kaldırıldı.")}>
            <Crown />
            Liderliği kaldır
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem
            disabled={!LEAD_ROLES.includes(role)}
            onSelect={() => run(() => api(`/api/teams/${teamId}/members/${memberId}`, { method: "PATCH", body: { isLead: true } }), "Ekip lideri atandı.")}
          >
            <Crown />
            {LEAD_ROLES.includes(role) ? "Ekip lideri yap" : "Lider olamaz (Çalışan rolü)"}
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant="destructive"
          onSelect={() => run(() => api(`/api/teams/${teamId}/members/${memberId}`, { method: "DELETE" }), "Çalışan ekipten çıkarıldı.")}
        >
          <UserMinus />
          Ekipten çıkar
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
