"use client";

import { useSyncExternalStore } from "react";
import { relativeTime } from "@/components/notifications/notification-meta";

/**
 * "3 dakika önce" gibi göreli zaman.
 *
 * Sunucu ile tarayıcı aynı anı farklı dakikada çizebilir (ör. "3 dakika" / "4 dakika");
 * bu yüzden hydration sırasında metin farkı bastırılır, ardından tarayıcı saatiyle
 * yeniden çizilir ve her dakika güncellenir.
 */
export function RelativeTime({ date, className }: { date: Date | string; className?: string }) {
  const minute = useSyncExternalStore(subscribe, currentMinute, () => null);
  const d = new Date(date);
  return (
    <time
      dateTime={d.toISOString()}
      title={d.toLocaleString("tr-TR", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Istanbul" })}
      className={className}
      suppressHydrationWarning
    >
      {minute === null ? relativeTime(d) : relativeTime(d, minute * 60_000)}
    </time>
  );
}

function currentMinute() {
  return Math.floor(Date.now() / 60_000);
}

function subscribe(onChange: () => void) {
  const id = setInterval(onChange, 30_000);
  return () => clearInterval(id);
}
