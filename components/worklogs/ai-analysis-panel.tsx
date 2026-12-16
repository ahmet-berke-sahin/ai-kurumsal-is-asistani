"use client";

import { CalendarDays, CheckCircle2, CircleDashed, Sparkles, Users, Wand2, X } from "lucide-react";
import { DemoBadge } from "@/components/ai/demo-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { fmt } from "@/lib/format";
import { PRIORITY_LABELS } from "@/lib/labels";
import type { ApprovedTask, WorkAnalysis } from "@/lib/validations/ai";

export type AnalysisState = {
  analysis: WorkAnalysis & { projectId: string | null };
  meta: { provider: string; model: string; demo: boolean; cached: boolean };
};

export type TaskDraft = ApprovedTask & { selected: boolean };

/**
 * AI önerilerinin önizlemesi. Hiçbir öneri otomatik kaydedilmez:
 * - "Forma uygula" alanları forma kopyalar (kullanıcı yine düzenleyebilir),
 * - görevler yalnızca kullanıcı işaretlerse ve kaydı kaydederse oluşturulur.
 */
export function AIAnalysisPanel({
  state,
  tasks,
  onTasksChange,
  onApply,
  onDismiss,
  disabled,
}: {
  state: AnalysisState;
  tasks: TaskDraft[];
  onTasksChange: (tasks: TaskDraft[]) => void;
  onApply: () => void;
  onDismiss: () => void;
  disabled?: boolean;
}) {
  const a = state.analysis;
  const update = (i: number, patch: Partial<TaskDraft>) => onTasksChange(tasks.map((t, j) => (j === i ? { ...t, ...patch } : t)));
  const selected = tasks.filter((t) => t.selected).length;

  return (
    <section aria-label="Yapay zekâ önerileri" className="grid gap-4 rounded-lg border border-brand/30 bg-accent/40 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Sparkles className="size-4 text-brand" />
        <h3 className="text-sm font-semibold">Yapay zekâ önerileri</h3>
        {state.meta.demo && <DemoBadge />}
        {state.meta.cached && <Badge variant="secondary" className="font-normal">Önbellekten</Badge>}
        <Button type="button" variant="ghost" size="icon" className="ml-auto size-7" onClick={onDismiss} aria-label="Önerileri kapat" disabled={disabled}>
          <X className="size-4" />
        </Button>
      </div>
      <p className="-mt-2 text-xs text-muted-foreground">Öneriler siz onaylamadan kaydedilmez. Kontrol edin, düzenleyin, sonra forma uygulayın.</p>

      <dl className="grid gap-2 text-sm sm:grid-cols-2">
        <Row label="Başlık" value={a.title} />
        <Row label="Proje" value={a.projectName} />
        <Row label="Kategori" value={a.category} />
        <Row label="Öncelik" value={a.priority ? PRIORITY_LABELS[a.priority] : null} />
        {a.description && <Row label="Özet" value={a.description} wide />}
      </dl>

      {(a.completedItems.length > 0 || a.pendingItems.length > 0) && (
        <div className="grid gap-3 sm:grid-cols-2">
          <ItemList title="Tamamlanan" items={a.completedItems} icon={<CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" />} />
          <ItemList title="Bekleyen" items={a.pendingItems} icon={<CircleDashed className="mt-0.5 size-4 shrink-0 text-warning" />} />
        </div>
      )}

      <Button type="button" size="sm" variant="secondary" className="justify-self-start" onClick={onApply} disabled={disabled}>
        <Wand2 />
        Forma uygula
      </Button>

      {tasks.length > 0 && (
        <fieldset className="grid gap-2">
          <legend className="mb-1 text-sm font-medium">
            Önerilen görevler <span className="font-normal text-muted-foreground">· oluşturmak istediklerinizi işaretleyin ({selected} seçili)</span>
          </legend>
          {tasks.map((t, i) => (
            <div key={i} className="grid grid-cols-[auto_1fr] items-center gap-x-2 gap-y-2 rounded-md bg-background p-2 sm:grid-cols-[auto_1fr_8.5rem_9.5rem]">
              <Checkbox checked={t.selected} onCheckedChange={(v) => update(i, { selected: v === true })} aria-label={`"${t.title}" görevini oluştur`} disabled={disabled} />
              <Input value={t.title} onChange={(e) => update(i, { title: e.target.value })} aria-label="Görev başlığı" maxLength={200} disabled={disabled} className="h-8" />
              <Select value={t.priority} onValueChange={(v) => update(i, { priority: v as TaskDraft["priority"] })} disabled={disabled}>
                <SelectTrigger className="col-start-2 h-8 w-full sm:col-start-auto" aria-label="Öncelik"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(PRIORITY_LABELS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
                </SelectContent>
              </Select>
              <Input type="date" value={t.dueDate ?? ""} onChange={(e) => update(i, { dueDate: e.target.value || null })} aria-label="Teslim tarihi" disabled={disabled} className="col-start-2 h-8 sm:col-start-auto" />
            </div>
          ))}
          <p className="text-xs text-muted-foreground">İşaretlenen görevler kayıtla birlikte size atanarak oluşturulur.</p>
        </fieldset>
      )}

      {(a.dates.length > 0 || a.meetings.length > 0) && (
        <div className="grid gap-3 text-sm sm:grid-cols-2">
          {a.dates.length > 0 && (
            <div>
              <p className="mb-1.5 text-xs font-medium text-muted-foreground">İlgili tarihler</p>
              <ul className="grid gap-1">
                {a.dates.map((d, i) => (
                  <li key={i} className="flex gap-2"><CalendarDays className="mt-0.5 size-4 shrink-0 text-muted-foreground" />{fmt.dateOnlyShort(d.date!)} · {d.label}</li>
                ))}
              </ul>
            </div>
          )}
          {a.meetings.length > 0 && (
            <div>
              <p className="mb-1.5 text-xs font-medium text-muted-foreground">Toplantı bilgileri</p>
              <ul className="grid gap-1">
                {a.meetings.map((m, i) => (
                  <li key={i} className="flex gap-2">
                    <Users className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                    <span>{m.title}{m.date && ` · ${fmt.dateOnlyShort(m.date)}`}{m.participants.length > 0 && ` · ${m.participants.join(", ")}`}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function Row({ label, value, wide }: { label: string; value: string | null; wide?: boolean }) {
  return (
    <div className={wide ? "sm:col-span-2" : undefined}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={value ? "" : "text-muted-foreground"}>{value ?? "—"}</dd>
    </div>
  );
}

function ItemList({ title, items, icon }: { title: string; items: string[]; icon: React.ReactNode }) {
  if (items.length === 0) return null;
  return (
    <div>
      <p className="mb-1.5 text-xs font-medium text-muted-foreground">{title}</p>
      <ul className="grid gap-1 text-sm">
        {items.map((item, i) => <li key={i} className="flex gap-2">{icon}{item}</li>)}
      </ul>
    </div>
  );
}
