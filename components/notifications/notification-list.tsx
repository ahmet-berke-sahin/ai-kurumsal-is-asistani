"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { BellOff, CheckCheck, Circle, CircleCheck, Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/feedback/empty-state";
import {
  NOTIFICATION_META,
  type NotificationTypeKey,
} from "@/components/notifications/notification-meta";
import { RelativeTime } from "@/components/ui/relative-time";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { api } from "@/lib/api/client";
import { cn } from "@/lib/utils";

type Item = {
  id: string;
  type: NotificationTypeKey;
  title: string;
  body: string | null;
  link: string | null;
  readAt: string | null;
  createdAt: string;
};
type Page = { items: Item[]; nextCursor: string | null; unread: number };
type Filter = "all" | "unread";

export function NotificationList() {
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>("all");
  const [items, setItems] = useState<Item[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [unread, setUnread] = useState(0);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [loadingMore, setLoadingMore] = useState(false);

  const fetchPage = useCallback(
    (f: Filter, after?: string) =>
      api<Page>(`/api/notifications?filter=${f}&limit=20${after ? `&cursor=${encodeURIComponent(after)}` : ""}`),
    [],
  );

  const reload = useCallback(
    async (f: Filter) => {
      setStatus("loading");
      try {
        const page = await fetchPage(f);
        setItems(page.items);
        setCursor(page.nextCursor);
        setUnread(page.unread);
        setStatus("ready");
      } catch {
        setStatus("error");
      }
    },
    [fetchPage],
  );

  useEffect(() => {
    // Sekme değiştiğinde listeyi API'den yeniden yükle.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void reload(filter);
  }, [filter, reload]);

  async function loadMore() {
    if (!cursor) return;
    setLoadingMore(true);
    try {
      const page = await fetchPage(filter, cursor);
      setItems((prev) => [...prev, ...page.items]);
      setCursor(page.nextCursor);
    } catch {
      toast.error("Daha fazla bildirim yüklenemedi.");
    } finally {
      setLoadingMore(false);
    }
  }

  async function toggleRead(item: Item) {
    const read = !item.readAt;
    // İyimser güncelleme: arayüz hemen değişir, hata olursa geri alınır.
    setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, readAt: read ? new Date().toISOString() : null } : i)));
    setUnread((u) => u + (read ? -1 : 1));
    try {
      await api(`/api/notifications/${item.id}`, { method: "PATCH", body: { read } });
      if (filter === "unread" && read) setItems((prev) => prev.filter((i) => i.id !== item.id));
      router.refresh();
    } catch (err) {
      setItems((prev) => prev.map((i) => (i.id === item.id ? item : i)));
      setUnread((u) => u + (read ? 1 : -1));
      toast.error(err instanceof Error ? err.message : "İşlem başarısız.");
    }
  }

  async function openItem(item: Item) {
    if (!item.readAt) await toggleRead(item);
    if (item.link) router.push(item.link);
  }

  async function readAll() {
    try {
      const { updated } = await api<{ updated: number }>("/api/notifications/read-all", { method: "POST" });
      toast.success(updated > 0 ? `${updated} bildirim okundu olarak işaretlendi.` : "Okunmamış bildirim yok.");
      await reload(filter);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "İşlem başarısız.");
    }
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs value={filter} onValueChange={(v) => setFilter(v as Filter)}>
          <TabsList>
            <TabsTrigger value="all">Tümü</TabsTrigger>
            <TabsTrigger value="unread">
              Okunmamış
              {unread > 0 && (
                <span className="ml-1.5 rounded-full bg-brand px-1.5 text-[10px] leading-4 font-semibold text-white">{unread}</span>
              )}
            </TabsTrigger>
          </TabsList>
        </Tabs>
        <Button variant="outline" size="sm" onClick={readAll} disabled={unread === 0}>
          <CheckCheck />
          Tümünü okundu yap
        </Button>
      </div>

      {status === "loading" ? (
        <Card className="gap-0 divide-y py-0">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="flex gap-3 p-4">
              <Skeleton className="size-9 rounded-full" />
              <div className="grid flex-1 gap-2">
                <Skeleton className="h-4 w-1/3" />
                <Skeleton className="h-3 w-2/3" />
              </div>
            </div>
          ))}
        </Card>
      ) : status === "error" ? (
        <EmptyState
          icon={RefreshCw}
          title="Bildirimler yüklenemedi"
          description="Bağlantınızı kontrol edip tekrar deneyin."
          action={
            <Button variant="outline" size="sm" onClick={() => reload(filter)}>
              Tekrar dene
            </Button>
          }
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={BellOff}
          title={filter === "unread" ? "Okunmamış bildiriminiz yok" : "Henüz bildiriminiz yok"}
          description="Görev atamaları, yaklaşan teslim tarihleri, toplantı hatırlatmaları ve şirket davetleri burada görünür."
        />
      ) : (
        <Card className="gap-0 divide-y py-0">
          {items.map((item) => {
            const meta = NOTIFICATION_META[item.type];
            const Icon = meta.icon;
            return (
              <div key={item.id} className={cn("group flex items-start gap-3 p-4 transition-colors", !item.readAt && "bg-accent/40")}>
                <span className={cn("grid size-9 shrink-0 place-items-center rounded-full", meta.tone)}>
                  <Icon className="size-4" />
                </span>
                <button type="button" onClick={() => openItem(item)} className="min-w-0 flex-1 text-left outline-none focus-visible:underline">
                  <span className="flex flex-wrap items-center gap-x-2">
                    <span className={cn("text-sm", !item.readAt && "font-semibold")}>{item.title}</span>
                    <span className="text-xs text-muted-foreground">· {meta.label}</span>
                  </span>
                  {item.body && <span className="mt-0.5 block text-sm text-muted-foreground">{item.body}</span>}
                  <span className="mt-1 block text-xs text-muted-foreground"><RelativeTime date={item.createdAt} /></span>
                </button>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-8 shrink-0 text-muted-foreground"
                      onClick={() => toggleRead(item)}
                      aria-label={item.readAt ? "Okunmadı olarak işaretle" : "Okundu olarak işaretle"}
                    >
                      {item.readAt ? <Circle /> : <CircleCheck />}
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>{item.readAt ? "Okunmadı yap" : "Okundu yap"}</TooltipContent>
                </Tooltip>
              </div>
            );
          })}
          {cursor && (
            <div className="p-3 text-center">
              <Button variant="ghost" size="sm" onClick={loadMore} disabled={loadingMore}>
                {loadingMore && <Loader2 className="animate-spin" />}
                Daha fazla göster
              </Button>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
