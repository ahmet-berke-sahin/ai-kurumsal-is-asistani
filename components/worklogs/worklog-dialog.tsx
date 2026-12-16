"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import type { AIAccess } from "@/components/ai/types";
import { FormField, fieldErrors } from "@/components/forms/form-field";
import { AIAnalysisPanel, type AnalysisState, type TaskDraft } from "@/components/worklogs/ai-analysis-panel";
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
 * Kullanıcının yazdığı ham metin olduğu gibi saklanır (AI çalışmasa da kayıt kaybolmaz).
 * Yeni kayıtta "AI ile analiz et" metinden öneriler çıkarır; öneriler yalnızca kullanıcı
 * onaylayınca forma/kayda geçer.
 */
export function WorkLogDialog({
  trigger,
  log,
  projects,
  categories,
  ai,
}: {
  trigger: ReactNode;
  log?: WorkLogFormValues;
  projects: { id: string; name: string }[];
  categories: string[];
  ai?: AIAccess;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [projectId, setProjectId] = useState<string | null>(log?.project?.id ?? null);
  const [priority, setPriority] = useState<PriorityKey | null>(log?.priority ?? null);
  const [completed, setCompleted] = useState<string[]>(log?.completedItems ?? []);
  const [pendingItems, setPendingItems] = useState<string[]>(log?.pendingItems ?? []);
  const [title, setTitle] = useState(log?.title ?? "");
  const [content, setContent] = useState(log?.content ?? "");
  const [category, setCategory] = useState(log?.category ?? "");
  const [workDate, setWorkDate] = useState(() => (log ? new Date(log.workDate).toISOString().slice(0, 10) : dayKey(new Date())));
  const [analysis, setAnalysis] = useState<AnalysisState | null>(null);
  const [taskDrafts, setTaskDrafts] = useState<TaskDraft[]>([]);
  const [analyzing, setAnalyzing] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const editing = Boolean(log);

  function resetForm() {
    setTitle("");
    setContent("");
    setCategory("");
    setProjectId(null);
    setPriority(null);
    setCompleted([]);
    setPendingItems([]);
    setAnalysis(null);
    setTaskDrafts([]);
  }

  async function analyze() {
    setAnalyzing(true);
    try {
      const res = await api<AnalysisState>("/api/ai/work-analysis", { body: { text: content, workDate } });
      setAnalysis(res);
      setTaskDrafts(
        res.analysis.suggestedTasks.map((t) => ({ title: t.title ?? "", priority: t.priority ?? "MEDIUM", dueDate: t.dueDate, selected: false })),
      );
    } catch (err) {
      // AI hatası formu etkilemez: kullanıcı kaydı elle tamamlayabilir.
      toast.error(err instanceof Error ? err.message : "Analiz yapılamadı.");
    } finally {
      setAnalyzing(false);
    }
  }

  /** Önerileri forma kopyalar: boş alanları doldurur, listeleri tekrarsız birleştirir. */
  function applyAnalysis() {
    if (!analysis) return;
    const a = analysis.analysis;
    if (a.title) setTitle(a.title);
    if (a.category) setCategory(a.category);
    if (a.priority) setPriority(a.priority);
    if (a.projectId) setProjectId(a.projectId);
    const merge = (prev: string[], next: string[]) => [...prev.filter(Boolean), ...next.filter((x) => !prev.includes(x))];
    setCompleted((prev) => merge(prev, a.completedItems));
    setPendingItems((prev) => merge(prev, a.pendingItems));
    toast.success("Öneriler forma uygulandı. Kaydetmeden önce düzenleyebilirsiniz.");
  }

  const projectOptions = log?.project && !projects.some((p) => p.id === log.project!.id) ? [log.project, ...projects] : projects;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const approvedTasks = taskDrafts.filter((t) => t.selected).map((t) => ({ title: t.title, priority: t.priority, dueDate: t.dueDate }));
    const parsed = workLogSchema.safeParse({
      title,
      content,
      workDate,
      category,
      projectId,
      priority,
      completedItems: completed,
      pendingItems,
      ai: !editing && analysis ? { analysis: analysis.analysis, provider: analysis.meta.provider, model: analysis.meta.model, tasks: approvedTasks } : undefined,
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
        toast.success(approvedTasks.length ? `İş kaydı ve ${approvedTasks.length} görev oluşturuldu.` : "İş kaydı oluşturuldu.");
        resetForm();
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
  const busy = pending || analyzing;
  const canAnalyze = !editing && ai?.available;

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) setErrors({}); }}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{editing ? "İş kaydını düzenle" : "Yeni iş kaydı"}</DialogTitle>
          <DialogDescription>Gün içinde yaptıklarınızı kendi cümlelerinizle yazın; metniniz olduğu gibi saklanır.</DialogDescription>
        </DialogHeader>
        <form id="worklog-form" onSubmit={onSubmit} noValidate className="grid gap-4">
          <div className="grid gap-1.5">
            <Label htmlFor="content">Bugün neler yaptınız?</Label>
            <Textarea
              id="content"
              name="content"
              rows={6}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Bugün ABC şirketiyle müşteri toplantısı gerçekleştirdim. Mobil uygulamanın tasarımını tamamladım. Yazılım ekibinden API bağlantısı için dönüş bekliyorum. Yarın müşteri sunumunu hazırlamam gerekiyor."
              aria-invalid={Boolean(errors.content)}
              disabled={busy}
              autoFocus
            />
            {errors.content && <p className="text-xs text-destructive">{errors.content}</p>}
            {!editing && ai && (
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" size="sm" variant="outline" onClick={analyze} disabled={!canAnalyze || busy || content.trim().length < 20}>
                  {analyzing ? <Loader2 className="animate-spin" /> : <Sparkles className="text-brand" />}
                  {analyzing ? "Analiz ediliyor…" : "AI ile analiz et"}
                </Button>
                <span className="text-xs text-muted-foreground">
                  {!ai.available ? ai.reason : content.trim().length < 20 ? "Analiz için en az 20 karakter yazın." : "Metninizden başlık, maddeler ve görev önerileri çıkarır."}
                </span>
              </div>
            )}
          </div>
          {analysis && (
            <AIAnalysisPanel
              state={analysis}
              tasks={taskDrafts}
              onTasksChange={setTaskDrafts}
              onApply={applyAnalysis}
              onDismiss={() => { setAnalysis(null); setTaskDrafts([]); }}
              disabled={busy}
            />
          )}
          <div className="grid gap-4 sm:grid-cols-[1fr_11rem]">
            <FormField id="title" label="Başlık" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="ör. ABC müşteri toplantısı" error={errors.title} disabled={busy} />
            <FormField id="workDate" label="Tarih" type="date" value={workDate} onChange={(e) => setWorkDate(e.target.value)} max={today} error={errors.workDate} disabled={busy} />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="grid gap-1.5">
              <Label htmlFor="wl-project">Proje</Label>
              <OptionSelect id="wl-project" value={projectId} onChange={setProjectId} options={projectOptions} noneLabel="Projesiz" disabled={busy} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="category">Kategori</Label>
              <FormFieldWithList id="category" value={category} onChange={setCategory} options={categories} disabled={busy} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="wl-priority">Öncelik</Label>
              <Select value={priority ?? NONE} onValueChange={(v) => setPriority(v === NONE ? null : (v as PriorityKey))} disabled={busy}>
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
              <ItemsInput id="completed" items={completed} onChange={setCompleted} placeholder="ör. Mobil tasarım tamamlandı" addLabel="Tamamlanan ekle" disabled={busy} />
              {errors.completedItems && <p className="text-xs text-destructive">{errors.completedItems}</p>}
            </div>
            <div className="grid content-start gap-1.5">
              <Label htmlFor="pending-items">Bekleyen işler</Label>
              <ItemsInput id="pending-items" items={pendingItems} onChange={setPendingItems} placeholder="ör. API için dönüş bekleniyor" addLabel="Bekleyen ekle" disabled={busy} />
              {errors.pendingItems && <p className="text-xs text-destructive">{errors.pendingItems}</p>}
            </div>
          </div>
        </form>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={pending}>Vazgeç</Button>
          <Button type="submit" form="worklog-form" disabled={busy}>
            {pending && <Loader2 className="animate-spin" />}
            {editing ? "Kaydet" : "Kaydı oluştur"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Serbest metin + daha önce kullanılan kategorilerden öneri (datalist). */
function FormFieldWithList({ id, value, onChange, options, disabled }: { id: string; value: string; onChange: (v: string) => void; options: string[]; disabled?: boolean }) {
  return (
    <>
      <input
        id={id}
        name={id}
        list={`${id}-list`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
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
