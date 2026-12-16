"use client";

import { useState } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { DemoBadge } from "@/components/ai/demo-badge";
import type { AIAccess } from "@/components/ai/types";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api/client";

/** Günlük AI değerlendirmesi. Kullanıcı istemeden AI çağrılmaz. */
export function DailyInsight({ initial, ai }: { initial: string | null; ai: AIAccess }) {
  const [insight, setInsight] = useState(initial);
  const [pending, setPending] = useState(false);

  async function generate() {
    setPending(true);
    try {
      const res = await api<{ insight: string }>("/api/ai/daily-insight", { method: "POST" });
      setInsight(res.insight);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Değerlendirme oluşturulamadı.");
    } finally {
      setPending(false);
    }
  }

  if (!ai.available && !insight) return null;
  return (
    <section aria-label="Günlük değerlendirme" className="flex flex-col gap-3 rounded-xl border border-dashed border-brand/40 bg-accent/30 p-4 sm:flex-row sm:items-center">
      <div className="grid size-9 shrink-0 place-items-center rounded-full bg-background text-brand"><Sparkles className="size-4" /></div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm font-semibold">Günlük değerlendirme</p>
          <span className="text-xs text-muted-foreground">Yapay zekâ tarafından yazıldı</span>
          {ai.demo && insight?.startsWith("Demo") && <DemoBadge />}
        </div>
        <p className="mt-0.5 text-sm text-muted-foreground">{insight ?? "Bugünkü görevlerinize ve toplantılarınıza göre kısa bir değerlendirme alın."}</p>
      </div>
      {!insight && (
        <Button size="sm" variant="outline" onClick={generate} disabled={pending} className="shrink-0">
          {pending ? <Loader2 className="animate-spin" /> : <Sparkles />}
          Oluştur
        </Button>
      )}
    </section>
  );
}
