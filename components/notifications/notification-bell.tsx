"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Bell, CheckCheck, Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  NOTIFICATION_META,
  type NotificationTypeKey,
} from "@/components/notifications/notification-meta";
import { RelativeTime } from "@/components/ui/relative-time";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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

/** Üst bardaki bildirim zili: açıldığında son bildirimleri API'den çeker. */
export function NotificationBell({ unread }: { unread: number }) {
  const router = useRouter();
  const [items, setItems] = useState<Item[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  async function load() {
    setLoading(true);
    setError(false);
    try {
      const data = await api<{ items: Item[] }>("/api/notifications?limit=6");
      setItems(data.items);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }

  async function open(item: Item) {
    if (!item.readAt) {
      await api(`/api/notifications/${item.id}`, { method: "PATCH", body: { read: true } }).catch(() => {});
    }
    if (item.link) router.push(item.link);
    router.refresh();
  }

  async function readAll() {
    try {
      await api("/api/notifications/read-all", { method: "POST" });
      setItems((prev) => prev?.map((i) => ({ ...i, readAt: i.readAt ?? new Date().toISOString() })) ?? null);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "İşlem başarısız.");
    }
  }

  return (
    <DropdownMenu onOpenChange={(isOpen) => isOpen && load()}>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={`Bildirimler (${unread} okunmamış)`}>
          <Bell />
          {unread > 0 && (
            <span className="absolute top-1 right-1 grid min-w-4 place-items-center rounded-full bg-brand px-1 text-[10px] leading-4 font-semibold text-white">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between px-3 py-2.5">
          <p className="text-sm font-semibold">Bildirimler</p>
          {unread > 0 && (
            <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={readAll}>
              <CheckCheck className="size-3.5" />
              Tümünü okundu yap
            </Button>
          )}
        </div>
        <DropdownMenuSeparator className="m-0" />
        <div className="max-h-96 overflow-y-auto">
          {loading && !items ? (
            <div className="grid place-items-center py-10 text-muted-foreground">
              <Loader2 className="size-5 animate-spin" />
            </div>
          ) : error ? (
            <p className="px-3 py-8 text-center text-sm text-muted-foreground">Bildirimler yüklenemedi.</p>
          ) : items && items.length === 0 ? (
            <div className="px-3 py-10 text-center">
              <Bell className="mx-auto size-8 text-muted-foreground/40" />
              <p className="mt-2 text-sm text-muted-foreground">Henüz bildiriminiz yok.</p>
            </div>
          ) : (
            items?.map((item) => {
              const meta = NOTIFICATION_META[item.type];
              const Icon = meta.icon;
              return (
                <DropdownMenuItem
                  key={item.id}
                  onSelect={() => open(item)}
                  className="items-start gap-3 rounded-none px-3 py-2.5"
                >
                  <span className={cn("mt-0.5 grid size-8 shrink-0 place-items-center rounded-full", meta.tone)}>
                    <Icon className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={cn("block truncate text-sm", !item.readAt && "font-semibold")}>{item.title}</span>
                    {item.body && <span className="line-clamp-2 text-xs text-muted-foreground">{item.body}</span>}
                    <span className="mt-0.5 block text-[11px] text-muted-foreground"><RelativeTime date={item.createdAt} /></span>
                  </span>
                  {!item.readAt && <span className="mt-2 size-2 shrink-0 rounded-full bg-brand" aria-label="Okunmamış" />}
                </DropdownMenuItem>
              );
            })
          )}
        </div>
        <DropdownMenuSeparator className="m-0" />
        <DropdownMenuItem asChild className="justify-center rounded-none py-2.5 text-sm font-medium">
          <Link href="/bildirimler">Tüm bildirimleri gör</Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
