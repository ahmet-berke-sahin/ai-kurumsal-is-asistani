"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { Building2, Loader2, Lock } from "lucide-react";
import { toast } from "sonner";
import { FormField, fieldErrors } from "@/components/forms/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { OptionSelect } from "@/components/work/option-select";
import { api } from "@/lib/api/client";
import { cn } from "@/lib/utils";
import { noteSchema } from "@/lib/validations/work";

export type NoteValues = {
  id: string;
  title: string;
  content: string;
  visibility: "PRIVATE" | "COMPANY";
  pinned: boolean;
  project: { id: string; name: string } | null;
};

/** Not oluşturma / düzenleme. Varsayılan görünürlük "Özel"dir. */
export function NoteDialog({ trigger, note, projects }: { trigger: ReactNode; note?: NoteValues; projects: { id: string; name: string }[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [visibility, setVisibility] = useState<"PRIVATE" | "COMPANY">(note?.visibility ?? "PRIVATE");
  const [pinned, setPinned] = useState(note?.pinned ?? false);
  const [projectId, setProjectId] = useState<string | null>(note?.project?.id ?? null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const editing = Boolean(note);
  const projectOptions = note?.project && !projects.some((p) => p.id === note.project!.id) ? [note.project, ...projects] : projects;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const parsed = noteSchema.safeParse({ title: data.get("title"), content: data.get("content"), visibility, pinned, projectId });
    if (!parsed.success) return setErrors(fieldErrors(parsed.error.issues));
    setErrors({});
    setPending(true);
    try {
      if (editing) {
        await api(`/api/notes/${note!.id}`, { method: "PATCH", body: parsed.data });
        toast.success("Not güncellendi.");
      } else {
        await api("/api/notes", { body: parsed.data });
        toast.success("Not oluşturuldu.");
        form.reset();
      }
      setOpen(false);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Not kaydedilemedi.");
    } finally {
      setPending(false);
    }
  }

  const options = [
    { value: "PRIVATE" as const, icon: Lock, title: "Özel", text: "Yalnızca siz görürsünüz. Yöneticiler dahil kimse erişemez." },
    { value: "COMPANY" as const, icon: Building2, title: "Şirket", text: "Şirketteki tüm çalışanlar okuyabilir." },
  ];

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) setErrors({}); }}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{editing ? "Notu düzenle" : "Yeni not"}</DialogTitle>
          <DialogDescription>Notlarınızı yalnızca siz düzenleyebilirsiniz.</DialogDescription>
        </DialogHeader>
        <form id="note-form" onSubmit={onSubmit} noValidate className="grid gap-4">
          <FormField id="title" label="Başlık" defaultValue={note?.title} error={errors.title} disabled={pending} autoFocus />
          <div className="grid gap-1.5">
            <Label htmlFor="content">İçerik</Label>
            <Textarea id="content" name="content" rows={8} defaultValue={note?.content} aria-invalid={Boolean(errors.content)} disabled={pending} />
            {errors.content && <p className="text-xs text-destructive">{errors.content}</p>}
          </div>
          <fieldset className="grid gap-2">
            <legend className="mb-1.5 text-sm font-medium">Görünürlük</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {options.map((o) => (
                <label
                  key={o.value}
                  className={cn(
                    "flex cursor-pointer gap-3 rounded-lg border p-3 transition-colors has-focus-visible:ring-2 has-focus-visible:ring-ring",
                    visibility === o.value ? "border-primary bg-accent/60" : "hover:bg-muted",
                  )}
                >
                  <input type="radio" name="visibility" value={o.value} checked={visibility === o.value} onChange={() => setVisibility(o.value)} className="sr-only" disabled={pending} />
                  <o.icon className="mt-0.5 size-4 shrink-0" />
                  <span>
                    <span className="block text-sm font-medium">{o.title}</span>
                    <span className="block text-xs text-muted-foreground">{o.text}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className="grid gap-4 sm:grid-cols-2 sm:items-end">
            <div className="grid gap-1.5">
              <Label htmlFor="note-project">Proje</Label>
              <OptionSelect id="note-project" value={projectId} onChange={setProjectId} options={projectOptions} noneLabel="Projesiz" disabled={pending} />
            </div>
            <div className="flex h-9 items-center gap-2">
              <Switch id="pinned" checked={pinned} onCheckedChange={setPinned} disabled={pending} />
              <Label htmlFor="pinned" className="font-normal">Üste sabitle</Label>
            </div>
          </div>
        </form>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={pending}>Vazgeç</Button>
          <Button type="submit" form="note-form" disabled={pending}>
            {pending && <Loader2 className="animate-spin" />}
            {editing ? "Kaydet" : "Oluştur"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
