import "server-only";
import { prisma } from "@/lib/db/prisma";
import { reportNarrativeSchema, type ReportNarrative } from "@/lib/validations/ai";
import { REPORT_TYPE_LABELS, type ReportTypeKey } from "@/lib/validations/report";
import type { Actor } from "@/services/company.service";
import { getReport } from "@/services/report.service";
import { hashKey, runAI } from "./ai.service";
import { buildUserMessage } from "./payload";

/**
 * REPORT GENERATOR — hesaplanmış rapor verisinden kurumsal bir yorum yazar.
 * Model sayıları HESAPLAMAZ; yalnızca sunucunun hesapladığı verileri yorumlar.
 * Yorum, gerçek verilerden ayrı olarak `aiNarrative` alanında saklanır.
 */

const SYSTEM = `Sen kurumsal raporlar yazan bir asistansın. Sana verilen ve veritabanından hesaplanmış rapor verilerini Türkçe, profesyonel ve yöneticiye sunulabilecek bir dille yorumla.
Kurallar:
- YALNIZCA verilen verileri kullan; sayı, isim veya olay uydurma. Sayıları değiştirme.
- Kısa ve somut ol. Görev ve proje adlarını örnek olarak kullanabilirsin.
- Veri azsa bunu belirt; abartılı övgüden kaçın.
- Kişileri yalnızca verilen sayılarla değerlendir; kişilik veya performans yargısı uydurma.
YALNIZCA şu JSON'u döndür: {"summary": string (2-4 cümle), "highlights": string[] (en fazla 5), "risks": string[] (en fazla 4), "nextSteps": string[] (en fazla 4)}`;

export function narrativeToMarkdown(n: ReportNarrative) {
  const section = (title: string, items: string[]) => (items.length ? `\n\n### ${title}\n${items.map((i) => `- ${i}`).join("\n")}` : "");
  return `${n.summary}${section("Öne çıkanlar", n.highlights)}${section("Riskler ve dikkat edilmesi gerekenler", n.risks)}${section("Önerilen sonraki adımlar", n.nextSteps)}`;
}

export async function generateNarrative(actor: Actor, reportId: string, now = new Date()) {
  const report = await getReport(actor, reportId);
  const d = report.data;
  const titles = <T extends { title: string }>(rows: T[], n: number) => rows.slice(0, n).map((r) => r.title);
  const payload = {
    rapor: REPORT_TYPE_LABELS[report.type as ReportTypeKey] ?? report.type,
    baslik: report.title,
    proje: d.project?.name ?? null,
    kapsam: d.subject ? `${d.subject.label}: ${d.subject.name}` : null,
    // Çalışan/ekip/şirket raporlarında iş kayıtları yalnızca adet olarak bulunur; içerik yoktur.
    isKayitlariYalnizcaAdet: d.workLogDetail === false,
    totals: d.workLogDetail === false ? { ...d.totals, completedItems: undefined } : d.totals,
    durumlar: d.statusCounts,
    projeDagilimi: d.byProject.slice(0, 8),
    uyeDagilimi: d.byMember.slice(0, 10),
    tamamlananGorevler: titles(d.completedTasks, 15),
    acikGorevler: d.openTasks.slice(0, 15).map((t) => ({ baslik: t.title, teslim: t.dueDate, gecikmis: t.overdue })),
    isKayitlari: d.workLogs.slice(0, 12).map((l) => ({ tarih: l.date, baslik: l.title, tamamlanan: l.completedItems.slice(0, 4), bekleyen: l.pendingItems.slice(0, 4) })),
    toplantilar: d.meetings.slice(0, 8).map((m) => ({ baslik: m.title, kararlar: m.decisions.slice(0, 4) })),
  };

  const res = await runAI(actor, {
    operation: "REPORT_GENERATE",
    system: SYSTEM,
    messages: [{ role: "user", content: buildUserMessage("Bu rapor verilerini yorumla.", { report: payload }) }],
    schema: reportNarrativeSchema,
    maxTokens: 1200,
    temperature: 0.4,
    // Aynı rapor verisi için tekrar ücret ödenmez.
    cacheKey: { reportId, data: hashKey(payload) },
    now,
  });

  const updated = await prisma.report.update({
    where: { id: report.id },
    data: { aiNarrative: narrativeToMarkdown(res.data), aiUsageLogId: res.usageLogId },
    select: { aiNarrative: true },
  });
  return { aiNarrative: updated.aiNarrative, demo: res.demo, cached: res.cached };
}
