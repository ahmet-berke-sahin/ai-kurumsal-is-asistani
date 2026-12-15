"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { api } from "@/lib/api/client";

type Prefs = {
  taskDueSoon: boolean;
  taskOverdue: boolean;
  taskAssigned: boolean;
  meetingReminder: boolean;
  announcements: boolean;
  aiBudget: boolean;
};

const ROWS: { key: keyof Prefs; title: string; description: string; adminOnly?: boolean }[] = [
  { key: "taskAssigned", title: "Görev atamaları", description: "Size yeni bir görev atandığında." },
  { key: "taskDueSoon", title: "Yaklaşan teslim tarihleri", description: "Görevinizin teslim tarihi yaklaştığında." },
  { key: "taskOverdue", title: "Geciken görevler", description: "Görevinizin teslim tarihi geçtiğinde." },
  { key: "meetingReminder", title: "Toplantı hatırlatmaları", description: "Katıldığınız toplantılardan önce." },
  { key: "announcements", title: "Yönetici duyuruları", description: "Şirket yöneticilerinin paylaştığı duyurular." },
  { key: "aiBudget", title: "AI bütçe uyarıları", description: "Şirketin AI kullanım bütçesi limite yaklaştığında.", adminOnly: true },
];

/** Her anahtar değiştiğinde yalnızca o alan kaydedilir; hata olursa geri alınır. */
export function NotificationPreferencesForm({ initial, isAdmin }: { initial: Prefs; isAdmin: boolean }) {
  const [prefs, setPrefs] = useState(initial);

  async function toggle(key: keyof Prefs, value: boolean) {
    setPrefs((p) => ({ ...p, [key]: value }));
    try {
      await api("/api/me/notification-preferences", { method: "PUT", body: { [key]: value } });
      toast.success("Tercihiniz kaydedildi.");
    } catch (err) {
      setPrefs((p) => ({ ...p, [key]: !value }));
      toast.error(err instanceof Error ? err.message : "Tercih kaydedilemedi.");
    }
  }

  return (
    <ul className="divide-y">
      {ROWS.filter((r) => !r.adminOnly || isAdmin).map((row) => (
        <li key={row.key} className="flex items-center justify-between gap-4 py-4 first:pt-0 last:pb-0">
          <div>
            <Label htmlFor={`pref-${row.key}`} className="text-sm font-medium">{row.title}</Label>
            <p className="text-sm text-muted-foreground">{row.description}</p>
          </div>
          <Switch id={`pref-${row.key}`} checked={prefs[row.key]} onCheckedChange={(v) => toggle(row.key, v)} />
        </li>
      ))}
    </ul>
  );
}
