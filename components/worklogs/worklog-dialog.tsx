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
import { ItemsInput } from "@/components/work/items-input";
import { NONE, OptionSelect } from "@/components/work/option-select";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api } from "@/lib/api/client";
import { PRIORITY_LABELS, type PriorityKey } from "@/lib/labels";
import { dayKey } from "@/lib/utils/dates";
import { workLogSchema } from "@/lib/validations/work";

export type WorkLogFormValues = {
  id: string;
  title: string;
  content: string;
  workDate: Date | string;
  category: string | null;
  priority: PriorityKey | null;
  completedItems: string[];
  pendingItems: string[];
  project: { id: string; name: string } | null;
};

/**
 * İş kaydı oluşturma / düzenleme.
 * Kullanıcının yazdığı ham metin olduğu gibi saklanır. Tamamlanan ve bekleyen işler
 * şimdilik elle girilir; Aşama 4'te AI bu alanları metinden önerecek (kullanıcı onayıyla).
 */
export function WorkLogDialog({
  trigger,
  log,
  projects,
  categories,
}: {
  trigger: ReactNode;
  log?: WorkLogFormValues;
  projects: { id: string; name: string }[];
  categories: string[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [projectId, setProjectId] = useState<string | null>(log?.project?.id ?? null);
  const [priority, setPriority] = useState<PriorityKey | null>(log?.priority ?? null);
  const [completed, setCompleted] = useState<string[]>(log?.completedItems ?? []);
  const [pendingItems, setPendingItems] = useState<string[]>(log?.pendingItems ?? []);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const editing = Boolean(log);

  const projectOptions = log?.project && !projects.some((p) => p.id === log.project!.id) ? [log.project, ...projects] : projects;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const parsed = workLogSchema.safeParse({
      title: data.get("title"),
      content: data.get("content"),
      workDate: data.get("workDate"),
      category: data.get("category"),
      projectId,
      priority,
      completedItems: completed,
      pendingItems,
    });
    if (!parsed.success) return setErrors(fieldErrors(parsed.error.issues));
    setErrors({});
    setPending(true);
    try {
      if (editing) {
        await api(`/api/work-logs/${log!.id}`, { method: "PATCH", body: parsed.data });
        toast.success("İş kaydı güncellendi.");
      } else {
        await api("/api/work-logs", { body: parsed.data });
        toast.success("İş kaydı oluşturuldu.");
        form.reset();
        setCompleted([]);
        setPendingItems([]);
      }
      setOpen(false);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "İş kaydı kaydedilemedi.");
    } finally {
      setPending(false);
    }
  }

  const today = dayKey(new Date());
  const workDate = log ? new Date(log.workDate).toISOString().slice(0, 10) : today;

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) setErrors({}); }}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{editing ? "İş kaydını düzenle" : "Yeni iş kaydı"}</DialogTitle>
          <DialogDescription>Gün içinde yaptıklarınızı kendi cümlelerinizle yazın; metniniz olduğu gibi saklanır.</DialogDescription>
        </DialogHeader>
        <form id="worklog-form" onSubmit={onSubmit} noValidate className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-[1fr_11rem]">
            <FormField id="title" label="Başlık" defaultValue={log?.title} placeholder="ör. ABC müşteri toplantısı" error={errors.title} disabled={pending} autoFocus />
            <FormField id="workDate" label="Tarih" type="date" defaultValue={workDate} max={today} error={errors.workDate} disabled={pending} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="content">Bugün neler yaptınız?</Label>
            <Textarea
              id="content"
              name="content"
              rows={6}
              defaultValue={log?.content}
              placeholder="Bugün ABC şirketiyle müşteri toplantısı gerçekleştirdim. Mobil uygulamanın tasarımını tamamladım…"
              aria-invalid={Boolean(errors.content)}
              disabled={pending}
            />
            {errors.content && <p className="text-xs text-destructive">{errors.content}</p>}
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="grid gap-1.5">
              <Label htmlFor="wl-project">Proje</Label>
              <OptionSelect id="wl-project" value={projectId} onChange={setProjectId} options={projectOptions} noneLabel="Projesiz" disabled={pending} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="category">Kategori</Label>
              <FormFieldWithList id="category" defaultValue={log?.category ?? ""} options={categories} disabled={pending} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="wl-priority">Öncelik</Label>
              <Select value={priority ?? NONE} onValueChange={(v) => setPriority(v === NONE ? null : (v as PriorityKey))} disabled={pending}>
                <SelectTrigger id="wl-priority" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Belirtilmedi</SelectItem>
                  {Object.entries(PRIORITY_LABELS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid content-start gap-1.5">
              <Label htmlFor="completed">Tamamlanan işler</Label>
              <ItemsInput id="completed" items={completed} onChange={setCompleted} placeholder="ör. Mobil tasarım tamamlandı" addLabel="Tamamlanan ekle" disabled={pending} />
              {errors.completedItems && <p className="text-xs text-destructive">{errors.completedItems}</p>}
            </div>
            <div className="grid content-start gap-1.5">
              <Label htmlFor="pending-items">Bekleyen işler</Label>
              <ItemsInput id="pending-items" items={pendingItems} onChange={setPendingItems} placeholder="ör. API için dönüş bekleniyor" addLabel="Bekleyen ekle" disabled={pending} />
              {errors.pendingItems && <p className="text-xs text-destructive">{errors.pendingItems}</p>}
            </div>
          </div>
        </form>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={pending}>Vazgeç</Button>
          <Button type="submit" form="worklog-form" disabled={pending}>
            {pending && <Loader2 className="animate-spin" />}
            {editing ? "Kaydet" : "Kaydı oluştur"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Serbest metin + daha önce kullanılan kategorilerden öneri (datalist). */
function FormFieldWithList({ id, defaultValue, options, disabled }: { id: string; defaultValue: string; options: string[]; disabled?: boolean }) {
  return (
    <>
      <input
        id={id}
        name={id}
        list={`${id}-list`}
        defaultValue={defaultValue}
        maxLength={60}
        placeholder="ör. Tasarım"
        disabled={disabled}
        className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50"
      />
      <datalist id={`${id}-list`}>
        {options.map((o) => <option key={o} value={o} />)}
      </datalist>
    </>
  );
}
