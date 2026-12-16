"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { Columns3, List, ListChecks, Loader2, Plus, Search, X } from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/feedback/empty-state";
import { KanbanBoard } from "@/components/tasks/kanban-board";
import { TaskFormDialog } from "@/components/tasks/task-form-dialog";
import { TaskSheet } from "@/components/tasks/task-sheet";
import { TaskTable } from "@/components/tasks/task-table";
import type { Task, TaskContext } from "@/components/tasks/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Pager } from "@/components/work/pager";
import { api } from "@/lib/api/client";
import { PRIORITY_LABELS, TASK_STATUS_LABELS, type TaskStatusKey } from "@/lib/labels";
import { TASK_DUE_FILTER_LABELS, TASK_SORT_LABELS } from "@/lib/validations/work";

const ALL = "__all__";

/**
 * Görevler sayfasının istemci kısmı.
 * Filtreler URL'de tutulur (paylaşılabilir, geri tuşu çalışır); sunucu filtrelenmiş listeyi döndürür.
 * Durum değişiklikleri iyimser (optimistic) uygulanır, hata olursa geri alınır.
 */
export function TasksView({
  initialTasks,
  ctx,
  view,
  openTaskId,
  fixedProjectId,
  showFilters = true,
  pagination,
  truncated = false,
}: {
  initialTasks: Task[];
  ctx: TaskContext;
  view: "list" | "kanban";
  openTaskId?: string | null;
  fixedProjectId?: string;
  showFilters?: boolean;
  /** Verilirse liste sunucuda sıralanmış ve sayfalıdır (Görevler sayfası). */
  pagination?: { page: number; pageCount: number; total: number; pageSize: number };
  /** Kanban'da sınır kadar görev geldi: bazı görevler gösterilmiyor olabilir. */
  truncated?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [isPending, startTransition] = useTransition();

  // Sunucudan yeni liste geldiğinde yerel durumu yenile (React'in önerdiği "önceki prop'u takip et" kalıbı).
  const [tasks, setTasks] = useState(initialTasks);
  const [prevInitial, setPrevInitial] = useState(initialTasks);
  if (prevInitial !== initialTasks) {
    setPrevInitial(initialTasks);
    setTasks(initialTasks);
  }

  const [selected, setSelected] = useState<Task | null>(null);
  const [now] = useState(() => Date.now());
  const [query, setQuery] = useState(params.get("ara") ?? "");

  // Bildirimden gelen ?gorev=<id> bağlantısı: listede yoksa API'den getir.
  useEffect(() => {
    if (!openTaskId) return;
    const inList = initialTasks.find((t) => t.id === openTaskId);
    if (inList) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSelected(inList);
      return;
    }
    api<Task>(`/api/tasks/${openTaskId}`)
      .then(setSelected)
      .catch(() => toast.error("Görev bulunamadı veya erişim yetkiniz yok."));
  }, [openTaskId, initialTasks]);

  function setParam(key: string, value: string | null) {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    next.delete("gorev");
    // Filtre veya görünüm değişince ilk sayfaya dönülür.
    next.delete("sayfa");
    startTransition(() => router.replace(`${pathname}?${next.toString()}`, { scroll: false }));
  }

  function clearFilters() {
    const next = new URLSearchParams();
    const view = params.get("gorunum");
    if (view) next.set("gorunum", view);
    setQuery("");
    startTransition(() => router.replace(next.toString() ? `${pathname}?${next.toString()}` : pathname, { scroll: false }));
  }

  // Arama kutusu: yazmayı bıraktıktan 350 ms sonra URL'ye yaz.
  useEffect(() => {
    if ((params.get("ara") ?? "") === query) return;
    const t = setTimeout(() => setParam("ara", query.trim() || null), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  function open(task: Task | null) {
    setSelected(task);
    const next = new URLSearchParams(params.toString());
    if (task) next.set("gorev", task.id);
    else next.delete("gorev");
    // Sunucuya gitmeden URL'yi güncelle (paylaşılabilir bağlantı).
    window.history.replaceState(null, "", `${pathname}?${next.toString()}`);
  }

  function replace(task: Task) {
    setTasks((prev) => (prev.some((t) => t.id === task.id) ? prev.map((t) => (t.id === task.id ? task : t)) : prev));
    setSelected((s) => (s?.id === task.id ? task : s));
  }

  async function patch(task: Task, body: { status?: TaskStatusKey; position?: number }) {
    const previous = task;
    setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, ...body } : t)));
    try {
      const updated = await api<Task>(`/api/tasks/${task.id}`, { method: "PATCH", body });
      replace(updated);
      router.refresh();
    } catch (err) {
      replace(previous);
      toast.error(err instanceof Error ? err.message : "Görev güncellenemedi.");
    }
  }

  const sorted = useMemo(
    () =>
      [...tasks].sort((a, b) => {
        // Liste görünümü: açık görevler önce, teslim tarihine göre.
        if ((a.status === "DONE") !== (b.status === "DONE")) return a.status === "DONE" ? 1 : -1;
        const ad = a.dueDate ? new Date(a.dueDate).getTime() : Infinity;
        const bd = b.dueDate ? new Date(b.dueDate).getTime() : Infinity;
        return ad - bd;
      }),
    [tasks],
  );

  const filtersActive = ["kapsam", "durum", "oncelik", "proje", "sorumlu", "ara", "teslim"].some((k) => params.get(k));
  // Sayfalı listede sıra sunucudan gelir; proje sayfasında istemcide sıralanır.
  const listTasks = pagination ? tasks : sorted;

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2">
        {showFilters && (
          <>
            <div className="relative w-full sm:w-60">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Görev ara…" className="pl-8" aria-label="Görev ara" />
            </div>
            <FilterSelect label="Kapsam" value={params.get("kapsam")} onChange={(v) => setParam("kapsam", v)} options={{ mine: "Bana atananlar", created: "Oluşturduklarım" }} allLabel="Tüm görünür görevler" />
            {view === "list" && <FilterSelect label="Durum" value={params.get("durum")} onChange={(v) => setParam("durum", v)} options={TASK_STATUS_LABELS} allLabel="Tüm durumlar" />}
            <FilterSelect label="Öncelik" value={params.get("oncelik")} onChange={(v) => setParam("oncelik", v)} options={PRIORITY_LABELS} allLabel="Tüm öncelikler" />
            {!fixedProjectId && (
              <FilterSelect label="Proje" value={params.get("proje")} onChange={(v) => setParam("proje", v)} options={Object.fromEntries(ctx.projects.map((p) => [p.id, p.name]))} allLabel="Tüm projeler" />
            )}
            {ctx.canAssign && (
              <FilterSelect label="Sorumlu" value={params.get("sorumlu")} onChange={(v) => setParam("sorumlu", v)} options={Object.fromEntries(ctx.members.map((m) => [m.id, m.name]))} allLabel="Tüm sorumlular" />
            )}
            <FilterSelect label="Teslim tarihi" value={params.get("teslim")} onChange={(v) => setParam("teslim", v)} options={TASK_DUE_FILTER_LABELS} allLabel="Tüm teslim tarihleri" />
            {view === "list" && pagination && (
              <FilterSelect
                label="Sıralama"
                value={params.get("sirala") === "due" ? null : params.get("sirala")}
                onChange={(v) => setParam("sirala", v)}
                options={{ priority: `Sırala: ${TASK_SORT_LABELS.priority}`, updated: `Sırala: ${TASK_SORT_LABELS.updated}`, created: `Sırala: ${TASK_SORT_LABELS.created}` }}
                allLabel={`Sırala: ${TASK_SORT_LABELS.due}`}
              />
            )}
            {filtersActive && (
              <Button variant="ghost" size="sm" onClick={clearFilters}>
                <X />
                Filtreleri temizle
              </Button>
            )}
            {isPending && <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Yükleniyor" />}
          </>
        )}
        <div className="ml-auto flex items-center gap-2">
          <Tabs value={view} onValueChange={(v) => setParam("gorunum", v === "list" ? null : v)}>
            <TabsList>
              <TabsTrigger value="list" aria-label="Liste görünümü"><List />Liste</TabsTrigger>
              <TabsTrigger value="kanban" aria-label="Kanban görünümü"><Columns3 />Kanban</TabsTrigger>
            </TabsList>
          </Tabs>
          <TaskFormDialog
            ctx={ctx}
            defaults={{ projectId: fixedProjectId ?? null }}
            lockProject={Boolean(fixedProjectId)}
            trigger={<Button><Plus />Yeni görev</Button>}
          />
        </div>
      </div>

      {truncated && (
        <p className="rounded-md border border-warning/40 bg-warning/5 px-3 py-2 text-sm">
          Kanban en fazla {tasks.length} görev gösterir; bazı görevler görünmüyor olabilir. Filtreleri daraltın veya liste görünümünü kullanın.
        </p>
      )}
      {tasks.length === 0 && view === "list" ? (
        <EmptyState
          icon={ListChecks}
          title={filtersActive ? "Filtrelere uyan görev yok" : "Henüz görev yok"}
          description={filtersActive ? "Filtreleri değiştirmeyi deneyin." : "İlk görevinizi oluşturarak başlayın."}
          action={
            filtersActive && (
              <Button variant="outline" size="sm" onClick={clearFilters}>
                Filtreleri temizle
              </Button>
            )
          }
        />
      ) : view === "list" ? (
        <>
          <TaskTable tasks={listTasks} now={now} hideProject={Boolean(fixedProjectId)} onOpen={open} onToggleDone={(t, done) => patch(t, { status: done ? "DONE" : "TODO" })} />
          {pagination && <Pager {...pagination} unit="görev" />}
        </>
      ) : (
        <KanbanBoard tasks={tasks} now={now} onOpen={open} onMove={(t, status, position) => patch(t, { status, position })} />
      )}

      <TaskSheet
        task={selected}
        ctx={ctx}
        onClose={() => open(null)}
        onChanged={replace}
        onDeleted={(id) => setTasks((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
  allLabel,
}: {
  label: string;
  value: string | null;
  onChange: (v: string | null) => void;
  options: Record<string, string>;
  allLabel: string;
}) {
  return (
    <Select value={value ?? ALL} onValueChange={(v) => onChange(v === ALL ? null : v)}>
      <SelectTrigger className="w-auto min-w-36" aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{allLabel}</SelectItem>
        {Object.entries(options).map(([k, v]) => (
          <SelectItem key={k} value={k}>
            {v}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
