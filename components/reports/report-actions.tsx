"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { FileDown, Loader2, RefreshCw, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { DemoBadge } from "@/components/ai/demo-badge";
import type { AIAccess } from "@/components/ai/types";
import { Markdown } from "@/components/assistant/markdown";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDelete } from "@/components/work/confirm-delete";
import { api } from "@/lib/api/client";

/** AI yorumu bölümü: gerçek verilerden görsel olarak ayrıdır ve açıkça etiketlenir. */
export function ReportNarrative({ reportId, narrative, ai }: { reportId: string; narrative: string | null; ai: AIAccess }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function generate() {
    setPending(true);
    try {
      await api(`/api/reports/${reportId}/narrative`, { method: "POST" });
      toast.success("AI yorumu oluşturuldu.");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "AI yorumu oluşturulamadı.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section aria-label="Yapay zekâ yorumu" className="rounded-xl border border-dashed border-brand/40 bg-accent/30 p-5">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Sparkles className="size-4 text-brand" />
        <h3 className="text-sm font-semibold">Yapay zekâ yorumu</h3>
        <Badge variant="outline" className="font-normal">AI tarafından yazıldı · gerçek veriler aşağıdadır</Badge>
        {ai.demo && narrative?.startsWith("Demo yorum") && <DemoBadge />}
        <Button size="sm" variant={narrative ? "ghost" : "default"} className="ml-auto" onClick={generate} disabled={!ai.available || pending}>
          {pending ? <Loader2 className="animate-spin" /> : narrative ? <RefreshCw /> : <Sparkles />}
          {narrative ? "Yeniden oluştur" : "AI yorumu oluştur"}
        </Button>
      </div>
      {narrative ? (
        <Markdown text={narrative} sources={[]} />
      ) : (
        <p className="text-sm text-muted-foreground">
          {ai.available ? "Rapor verilerinden kurumsal bir özet, riskler ve önerilen adımlar yazdırabilirsiniz." : ai.reason}
        </p>
      )}
      {narrative && <p className="mt-3 text-xs text-muted-foreground">Yapay zekâ yanılabilir; kararlarınızı aşağıdaki gerçek verilere dayandırın.</p>}
    </section>
  );
}

export function DeleteReportButton({ reportId }: { reportId: string }) {
  const router = useRouter();
  return (
    <ConfirmDelete
      trigger={<Button variant="ghost" className="text-destructive hover:text-destructive" aria-label="Raporu sil"><Trash2 /></Button>}
      title="Raporu sil"
      description="Bu rapor silinecek. Rapordaki kayıtlar (görevler, iş kayıtları) etkilenmez."
      onConfirm={async () => {
        try {
          await api(`/api/reports/${reportId}`, { method: "DELETE" });
          toast.success("Rapor silindi.");
          router.push("/raporlar");
          router.refresh();
        } catch (err) {
          toast.error(err instanceof Error ? err.message : "Rapor silinemedi.");
          throw err;
        }
      }}
    />
  );
}

/** Raporu PDF olarak indirir. Hata olursa ham JSON yerine anlaşılır bir bildirim gösterilir. */
export function DownloadPdfButton({ reportId }: { reportId: string }) {
  const [pending, setPending] = useState(false);

  async function download() {
    setPending(true);
    try {
      const res = await fetch(`/api/reports/${reportId}/pdf`, { credentials: "same-origin" });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
        throw new Error(body?.error?.message ?? "PDF oluşturulamadı.");
      }
      const blob = await res.blob();
      const disposition = res.headers.get("Content-Disposition") ?? "";
      const utf8 = disposition.match(/filename\*=UTF-8''([^;]+)/)?.[1];
      const ascii = disposition.match(/filename="([^"]+)"/)?.[1];
      const name = utf8 ? decodeURIComponent(utf8) : (ascii ?? "rapor.pdf");
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "PDF oluşturulamadı.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Button variant="outline" onClick={download} disabled={pending}>
      {pending ? <Loader2 className="animate-spin" /> : <FileDown />}
      PDF indir
    </Button>
  );
}
