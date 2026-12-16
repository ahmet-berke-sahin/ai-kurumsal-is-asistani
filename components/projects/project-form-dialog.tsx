"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { FormField, fieldErrors } from "@/components/forms/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { EnumSelect, OptionSelect } from "@/components/work/option-select";
import { api } from "@/lib/api/client";
import { PROJECT_STATUS, type ProjectStatusKey } from "@/lib/labels";
import { toDateInput } from "@/lib/utils/dates";
import { projectSchema } from "@/lib/validations/work";

export type ProjectFormValues = {
  id?: string;
  name: string;
  description: string | null;
  status: ProjectStatusKey;
  startDate: Date | string | null;
  endDate: Date | string | null;
  team?: { id: string; name: string } | null;
};

/** Proje oluşturma ve düzenleme penceresi. */
/**
 * Proje oluşturma ve düzenleme penceresi.
 * `teams`: seçilebilecek ekipler (ADMIN: tümü, ekip yöneticisi: lideri olduğu ekipler).
 * Ekip yalnızca değiştirildiyse gönderilir; böylece kullanıcının listesinde olmayan mevcut ekip korunur.
 */
export function ProjectFormDialog({ trigger, project, teams = [] }: { trigger: ReactNode; project?: ProjectFormValues; teams?: { id: string; name: string }[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<ProjectStatusKey>(project?.status ?? "PLANNING");
  const initialTeamId = project?.team?.id ?? null;
  const [teamId, setTeamId] = useState<string | null>(initialTeamId);
  const teamOptions = project?.team && !teams.some((t) => t.id === project.team!.id) ? [project.team, ...teams] : teams;
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const editing = Boolean(project?.id);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const parsed = projectSchema.safeParse({
      name: data.get("name"),
      description: data.get("description"),
      status,
      startDate: data.get("startDate"),
      endDate: data.get("endDate"),
      ...(teamId !== initialTeamId ? { teamId } : {}),
    });
    if (!parsed.success) return setErrors(fieldErrors(parsed.error.issues));
    setErrors({});
    setPending(true);
    try {
      if (editing) {
        await api(`/api/projects/${project!.id}`, { method: "PATCH", body: parsed.data });
        toast.success("Proje güncellendi.");
      } else {
        const created = await api<{ id: string }>("/api/projects", { body: parsed.data });
        toast.success("Proje oluşturuldu.");
        router.push(`/projeler/${created.id}`);
      }
      setOpen(false);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Proje kaydedilemedi.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) { setErrors({}); setTeamId(initialTeamId); } }}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{editing ? "Projeyi düzenle" : "Yeni proje"}</DialogTitle>
          <DialogDescription>{editing ? "Proje bilgilerini güncelleyin." : "Projeyi oluşturan kişi proje sahibi olur."}</DialogDescription>
        </DialogHeader>
        <form id="project-form" onSubmit={onSubmit} noValidate className="grid gap-4">
          <FormField id="name" label="Proje adı" defaultValue={project?.name} error={errors.name} disabled={pending} autoFocus />
          <div className="grid gap-1.5">
            <Label htmlFor="description">Açıklama</Label>
            <Textarea id="description" name="description" rows={3} defaultValue={project?.description ?? ""} disabled={pending} />
            {errors.description && <p className="text-xs text-destructive">{errors.description}</p>}
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="status">Durum</Label>
            <EnumSelect id="status" value={status} onChange={setStatus} labels={PROJECT_STATUS} disabled={pending} />
          </div>
          {teamOptions.length > 0 && (
            <div className="grid gap-1.5">
              <Label htmlFor="teamId">Ekip</Label>
              <OptionSelect id="teamId" value={teamId} onChange={setTeamId} options={teamOptions} noneLabel="Ekip yok" disabled={pending} />
              {errors.teamId && <p className="text-xs text-destructive">{errors.teamId}</p>}
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="startDate" label="Başlangıç" type="date" defaultValue={toDateInput(project?.startDate)} error={errors.startDate} disabled={pending} />
            <FormField id="endDate" label="Bitiş" type="date" defaultValue={toDateInput(project?.endDate)} error={errors.endDate} disabled={pending} />
          </div>
        </form>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={pending}>Vazgeç</Button>
          <Button type="submit" form="project-form" disabled={pending}>
            {pending && <Loader2 className="animate-spin" />}
            {editing ? "Kaydet" : "Oluştur"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
