"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { CheckCircle2, CircleDashed, ClipboardList, ListPlus, Loader2, MoreHorizontal, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import type { AIAccess } from "@/components/ai/types";
import { EmptyState } from "@/components/feedback/empty-state";
import { TaskFormDialog } from "@/components/tasks/task-form-dialog";
import type { TaskContext } from "@/components/tasks/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PriorityLabel } from "@/components/work/badges";
import { ConfirmDelete } from "@/components/work/confirm-delete";
import { OptionSelect } from "@/components/work/option-select";
import { Pager } from "@/components/work/pager";
import { WorkLogDialog, type WorkLogFormValues } from "@/components/worklogs/worklog-dialog";
import { api } from "@/lib/api/client";
import { fmt } from "@/lib/format";

type Log = WorkLogFormValues & { summary: string | null; createdAt: Date | string; _count: { tasks: number } };

export function WorkLogsView({
  logs,
  taskCtx,
  categories,
  ai,
  pagination,
}: {
  logs: Log[];
  taskCtx: TaskContext;
  categories: string[];
  ai: AIAccess;
  pagination: { page: number; pageCount: number; total: number; pageSize: number };
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [isPending, startTransition] = useTransition();
  const [query, setQuery] = useState(params.get("ara") ?? "");

  function setParam(key: string, value: string | null) {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    next.delete("sayfa"); // filtre değişince ilk sayfaya dön
    startTransition(() => router.replace(`${pathname}?${next.toString()}`, { scroll: false }));
  }

  function clearFilters() {
    setQuery("");
    startTransition(() => router.replace(pathname, { scroll: false }));
  }

  useEffect(() => {
    if ((params.get("ara") ?? "") === query) return;
    const t = setTimeout(() => setParam("ara", query.trim() || null), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  // Kayıtları güne göre grupla (workDate bir takvim günüdür).
  const groups = new Map<string, Log[]>();
  for (const log of logs) {
    const key = new Date(log.workDate).toISOString().slice(0, 10);
    groups.set(key, [...(groups.get(key) ?? []), log]);
  }

  const filtersActive = ["proje", "baslangic", "bitis", "ara", "kategori"].some((k) => params.get(k));
  const categoryOptions = categories.map((c) => ({ id: c, name: c }));
  const createButton = (
    <WorkLogDialog projects={taskCtx.projects} categories={categories} ai={ai} trigger={<Button><Plus />Yeni iş kaydı</Button>} />
  );

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-end gap-3">
        <div className="relative w-full sm:w-60">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Kayıtlarda ara…" className="pl-8" aria-label="İş kayıtlarında ara" />
        </div>
        <div className="w-44">
          <OptionSelect value={params.get("proje")} onChange={(v) => setParam("proje", v)} options={taskCtx.projects} noneLabel="Tüm projeler" ariaLabel="Proje filtresi" />
        </div>
        {categories.length > 0 && (
          <div className="w-44">
            <OptionSelect value={params.get("kategori")} onChange={(v) => setParam("kategori", v)} options={categoryOptions} noneLabel="Tüm kategoriler" ariaLabel="Kategori filtresi" />
          </div>
        )}
        <div className="grid gap-1">
          <Label htmlFor="from" className="text-xs text-muted-foreground">Başlangıç</Label>
          <Input id="from" type="date" className="w-40" value={params.get("baslangic") ?? ""} onChange={(e) => setParam("baslangic", e.target.value || null)} />
        </div>
        <div className="grid gap-1">
          <Label htmlFor="to" className="text-xs text-muted-foreground">Bitiş</Label>
          <Input id="to" type="date" className="w-40" value={params.get("bitis") ?? ""} onChange={(e) => setParam("bitis", e.target.value || null)} />
        </div>
        {filtersActive && (
          <Button variant="ghost" size="sm" className="mb-0.5" onClick={clearFilters}>
            <X />
            Filtreleri temizle
          </Button>
        )}
        {isPending && <Loader2 className="mb-2 size-4 animate-spin text-muted-foreground" aria-label="Yükleniyor" />}
        <div className="ml-auto">{createButton}</div>
      </div>

      {logs.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title={filtersActive ? "Filtrelere uyan kayıt yok" : "Henüz iş kaydınız yok"}
          description={filtersActive ? "Filtreleri değiştirmeyi deneyin." : "Günün sonunda yaptıklarınızı yazın; zamanla kendi dijital iş hafızanız oluşur."}
          action={filtersActive ? <Button variant="outline" size="sm" onClick={clearFilters}>Filtreleri temizle</Button> : createButton}
        />
      ) : (
        [...groups.entries()].map(([day, dayLogs]) => (
          <section key={day} className="grid gap-3" aria-label={fmt.dateOnly(day)}>
            <h3 className="text-sm font-semibold text-muted-foreground first-letter:uppercase">{fmt.dateOnly(day)}</h3>
            {dayLogs.map((log) => (
              <LogCard key={log.id} log={log} taskCtx={taskCtx} categories={categories} onDeleted={() => router.refresh()} />
            ))}
          </section>
        ))
      )}
      {logs.length > 0 && <Pager {...pagination} unit="kayıt" />}
    </div>
  );
}

function LogCard({ log, taskCtx, categories, onDeleted }: { log: Log; taskCtx: TaskContext; categories: string[]; onDeleted: () => void }) {
  async function remove() {
    try {
      await api(`/api/work-logs/${log.id}`, { method: "DELETE" });
      toast.success("İş kaydı silindi.");
      onDeleted();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "İş kaydı silinemedi.");
      throw err;
    }
  }

  return (
    <Card className="gap-0 py-0">
      <div className="flex items-start gap-3 p-5 pb-3">
        <div className="min-w-0 flex-1">
          <h4 className="font-semibold">{log.title}</h4>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            {log.project && <Badge variant="outline" className="font-normal">{log.project.name}</Badge>}
            {log.category && <Badge variant="secondary" className="font-normal">{log.category}</Badge>}
            {log.priority && <PriorityLabel priority={log.priority} />}
            {log._count.tasks > 0 && <span className="text-xs text-muted-foreground">{log._count.tasks} görev oluşturuldu</span>}
          </div>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="size-8 text-muted-foreground" aria-label="Kayıt işlemleri"><MoreHorizontal /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <WorkLogDialog
              log={log}
              projects={taskCtx.projects}
              categories={categories}
              trigger={<DropdownMenuItem onSelect={(e) => e.preventDefault()}><Pencil />Düzenle</DropdownMenuItem>}
            />
            <ConfirmDelete
              trigger={<DropdownMenuItem variant="destructive" onSelect={(e) => e.preventDefault()}><Trash2 />Sil</DropdownMenuItem>}
              title="İş kaydını sil"
              description={`"${log.title}" kaydı silinecek. Bu kayıttan oluşturulan görevler silinmez.`}
              onConfirm={remove}
            />
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <p className="px-5 text-sm leading-relaxed whitespace-pre-line text-foreground/90">{log.content}</p>
      {(log.completedItems.length > 0 || log.pendingItems.length > 0) && (
        <div className="mt-4 grid gap-4 border-t px-5 py-4 sm:grid-cols-2">
          {log.completedItems.length > 0 && (
            <div>
              <p className="mb-2 text-xs font-medium text-muted-foreground">Tamamlanan</p>
              <ul className="grid gap-1.5">
                {log.completedItems.map((item, i) => (
                  <li key={i} className="flex gap-2 text-sm">
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {log.pendingItems.length > 0 && (
            <div>
              <p className="mb-2 text-xs font-medium text-muted-foreground">Bekleyen</p>
              <ul className="grid gap-1.5">
                {log.pendingItems.map((item, i) => (
                  <li key={i} className="group flex items-start gap-2 text-sm">
                    <CircleDashed className="mt-0.5 size-4 shrink-0 text-warning" />
                    <span className="flex-1">{item}</span>
                    <TaskFormDialog
                      ctx={taskCtx}
                      defaults={{ title: item, projectId: log.project?.id ?? null, workLogId: log.id }}
                      trigger={
                        <Button variant="ghost" size="sm" className="h-6 px-2 text-xs text-muted-foreground" aria-label={`"${item}" maddesini göreve dönüştür`}>
                          <ListPlus className="size-3.5" />
                          Görev yap
                        </Button>
                      }
                    />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
      <p className="px-5 pt-3 pb-4 text-xs text-muted-foreground">Oluşturuldu: {fmt.dateTime(log.createdAt)}</p>
    </Card>
  );
}
