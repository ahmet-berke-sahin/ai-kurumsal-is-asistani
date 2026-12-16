"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { fieldErrors } from "@/components/forms/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { OptionSelect } from "@/components/work/option-select";
import { api } from "@/lib/api/client";
import { addDays, dayKey } from "@/lib/utils/dates";
import { can, type Role } from "@/lib/permissions/roles";
import { REPORT_TYPE_LABELS, REPORT_TYPE_PERMISSION, REPORT_TYPES, reportRequestSchema, type ReportTypeKey } from "@/lib/validations/report";

type Option = { id: string; name: string };

/** Rapor türüne göre varsayılan tarih aralığı (İstanbul günü). */
function presetRange(type: ReportTypeKey, now = new Date()) {
  const today = dayKey(now);
  const dow = (new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7;
  if (type === "DAILY") return { from: today, to: today };
  if (type === "WEEKLY") return { from: dayKey(addDays(now, -dow)), to: today };
  if (type === "MONTHLY") return { from: `${today.slice(0, 7)}-01`, to: today };
  return { from: dayKey(addDays(now, -29)), to: today };
}

export function ReportFormDialog({
  trigger,
  role,
  projects,
  members,
  teams,
}: {
  trigger: ReactNode;
  role: Role;
  projects: Option[];
  /** Çalışan raporu oluşturulabilecek kişiler (ADMIN: herkes; ekip yöneticisi: ekip üyeleri). */
  members: Option[];
  teams: Option[];
}) {
  // Rolün oluşturabildiği türler; asıl yetki kontrolü sunucudadır.
  const types = REPORT_TYPES.filter((t) => can(role, REPORT_TYPE_PERMISSION[t]));
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<ReportTypeKey>("WEEKLY");
  const [range, setRange] = useState(() => presetRange("WEEKLY"));
  const [projectId, setProjectId] = useState<string | null>(null);
  const [memberId, setMemberId] = useState<string | null>(null);
  const [teamId, setTeamId] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const parsed = reportRequestSchema.safeParse({
      type,
      ...range,
      projectId: type === "PROJECT" ? projectId : null,
      memberId: type === "EMPLOYEE" ? memberId : null,
      teamId: type === "TEAM" ? teamId : null,
    });
    if (!parsed.success) return setErrors(fieldErrors(parsed.error.issues));
    setErrors({});
    setPending(true);
    try {
      const created = await api<{ id: string }>("/api/reports", { body: parsed.data });
      toast.success("Rapor oluşturuldu.");
      setOpen(false);
      router.push(`/raporlar/${created.id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Rapor oluşturulamadı.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) setErrors({}); }}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Yeni rapor</DialogTitle>
          <DialogDescription>Rapor gerçek kayıtlardan hesaplanır. AI yorumu isteğe bağlıdır ve ayrıca eklenir.</DialogDescription>
        </DialogHeader>
        <form id="report-form" onSubmit={onSubmit} noValidate className="grid gap-4">
          <div className="grid gap-1.5">
            <Label htmlFor="r-type">Rapor türü</Label>
            <Select value={type} onValueChange={(v) => { setType(v as ReportTypeKey); setRange(presetRange(v as ReportTypeKey)); }} disabled={pending}>
              <SelectTrigger id="r-type" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                {types.map((t) => <SelectItem key={t} value={t}>{REPORT_TYPE_LABELS[t]}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          {type === "PROJECT" && (
            <div className="grid gap-1.5">
              <Label htmlFor="r-project">Proje</Label>
              <OptionSelect id="r-project" value={projectId} onChange={setProjectId} options={projects} noneLabel="Proje seçin" disabled={pending} />
              {errors.projectId && <p className="text-xs text-destructive">{errors.projectId}</p>}
            </div>
          )}
          {type === "EMPLOYEE" && (
            <div className="grid gap-1.5">
              <Label htmlFor="r-member">Çalışan</Label>
              <OptionSelect id="r-member" value={memberId} onChange={setMemberId} options={members} placeholder={members.length ? "Çalışan seçin" : "Rapor oluşturabileceğiniz çalışan yok"} disabled={pending || members.length === 0} />
              {errors.memberId && <p className="text-xs text-destructive">{errors.memberId}</p>}
            </div>
          )}
          {type === "TEAM" && (
            <div className="grid gap-1.5">
              <Label htmlFor="r-team">Ekip</Label>
              <OptionSelect id="r-team" value={teamId} onChange={setTeamId} options={teams} placeholder={teams.length ? "Ekip seçin" : "Lideri olduğunuz ekip yok"} disabled={pending || teams.length === 0} />
              {errors.teamId && <p className="text-xs text-destructive">{errors.teamId}</p>}
            </div>
          )}
          {(type === "EMPLOYEE" || type === "TEAM" || type === "COMPANY") && (
            <p className="-mt-1 text-xs text-muted-foreground">
              Bu raporda iş kayıtları yalnızca adet olarak yer alır; içerikleri sahibine özeldir. Özel notlar hiçbir rapora girmez.
            </p>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="r-from">Başlangıç</Label>
              <Input id="r-from" type="date" value={range.from} max={range.to} onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))} disabled={pending} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="r-to">Bitiş</Label>
              <Input id="r-to" type="date" value={range.to} min={range.from} onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))} disabled={pending} aria-invalid={Boolean(errors.to)} />
            </div>
          </div>
          {(errors.to || errors.from) && <p className="-mt-2 text-xs text-destructive">{errors.to ?? errors.from}</p>}
        </form>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={pending}>Vazgeç</Button>
          <Button type="submit" form="report-form" disabled={pending}>{pending && <Loader2 className="animate-spin" />}Oluştur</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
