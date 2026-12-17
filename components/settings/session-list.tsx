"use client";

import { useCallback, useEffect, useState } from "react";
import { Laptop, Loader2, LogOut, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { RelativeTime } from "@/components/ui/relative-time";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api/client";

type SessionItem = { id: string; ipAddress: string | null; userAgent: string | null; updatedAt: string; current: boolean };

/** User-Agent'tan okunabilir cihaz özeti çıkarır (yalnızca görüntüleme amaçlı). */
function describe(ua: string | null) {
  if (!ua) return { label: "Bilinmeyen cihaz", mobile: false };
  const browser = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Tarayıcı";
  const os = /Windows/.test(ua) ? "Windows" : /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Mac OS X/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "Bilinmeyen sistem";
  return { label: `${browser} · ${os}`, mobile: /Mobile|Android|iPhone/.test(ua) };
}

export function SessionList({ reloadKey = 0 }: { reloadKey?: number }) {
  const [sessions, setSessions] = useState<SessionItem[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setSessions(await api<SessionItem[]>("/api/me/sessions"));
    } catch {
      toast.error("Oturumlar yüklenemedi.");
      setSessions([]);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load, reloadKey]);

  async function revoke(id: string | "others") {
    setBusy(id);
    try {
      await api(id === "others" ? "/api/me/sessions" : `/api/me/sessions/${id}`, { method: "DELETE" });
      toast.success(id === "others" ? "Diğer tüm oturumlar kapatıldı." : "Oturum kapatıldı.");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Oturum kapatılamadı.");
    } finally {
      setBusy(null);
    }
  }

  if (!sessions) {
    return (
      <div className="grid grid-cols-1 gap-3">
        <Skeleton className="h-14" />
        <Skeleton className="h-14" />
      </div>
    );
  }

  const others = sessions.filter((s) => !s.current).length;

  return (
    <div className="grid grid-cols-1 gap-3">
      <ul className="divide-y rounded-lg border">
        {sessions.map((s) => {
          const d = describe(s.userAgent);
          const Icon = d.mobile ? Smartphone : Laptop;
          return (
            <li key={s.id} className="flex items-center gap-3 p-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground">
                <Icon className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                  {d.label}
                  {s.current && <Badge variant="secondary" className="bg-success/15 text-[oklch(0.45_0.11_155)]">Bu cihaz</Badge>}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {s.ipAddress && s.ipAddress !== "unknown" ? `${s.ipAddress} · ` : ""}Son etkinlik <RelativeTime date={s.updatedAt} />
                </p>
              </div>
              {!s.current && (
                <Button variant="ghost" size="sm" onClick={() => revoke(s.id)} disabled={busy !== null}>
                  {busy === s.id ? <Loader2 className="animate-spin" /> : <LogOut />}
                  Kapat
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      {others > 0 && (
        <div>
          <Button variant="outline" size="sm" onClick={() => revoke("others")} disabled={busy !== null}>
            {busy === "others" && <Loader2 className="animate-spin" />}
            Diğer tüm oturumları kapat ({others})
          </Button>
        </div>
      )}
    </div>
  );
}
