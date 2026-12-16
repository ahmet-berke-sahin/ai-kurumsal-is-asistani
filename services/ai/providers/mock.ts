import { addDays, dayKey } from "@/lib/utils/dates";
import { readPayload } from "../payload";
import type { AIProvider, GenerateRequest, GenerateResult } from "../types";

/**
 * DEMO SAĞLAYICI — gerçek bir yapay zekâ DEĞİLDİR.
 *
 * Yalnızca yerel geliştirme ve otomatik testler içindir (production'da seçilemez).
 * Basit kurallarla, şemaya uygun ve açıkça "demo" etiketli yanıtlar üretir; böylece
 * API anahtarı olmadan arayüz akışları ve AI katmanı (limitler, kayıt, önbellek) denenebilir.
 * Token sayıları metin uzunluğundan TAHMİN edilir.
 */
export class MockProvider implements AIProvider {
  readonly name = "mock";
  readonly model = "demo";
  readonly demo = true;

  async generate(req: GenerateRequest): Promise<GenerateResult> {
    const last = req.messages.at(-1)?.content ?? "";
    const payload = readPayload<Record<string, unknown>>(last) ?? {};
    const output = respond(req.operation, payload);
    const text = typeof output === "string" ? output : JSON.stringify(output);
    const prompt = Math.ceil((req.system.length + req.messages.reduce((s, m) => s + m.content.length, 0)) / 4);
    const completion = Math.ceil(text.length / 4);
    return { text, usage: { promptTokens: prompt, completionTokens: completion, totalTokens: prompt + completion } };
  }
}

const lower = (s: string) => s.toLocaleLowerCase("tr");
const sentences = (text: string) =>
  text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim().replace(/[.!?]+$/, ""))
    .filter((s) => s.length > 3);

function respond(operation: string, p: Record<string, unknown>): unknown {
  switch (operation) {
    case "WORK_ANALYZE":
      return analyze(String(p.text ?? ""), (p.projects as string[]) ?? [], String(p.today ?? dayKey(new Date())));
    case "ASSISTANT_CHAT": {
      const records = (p.records as { ref: string; title: string; date?: string | null }[]) ?? [];
      if (records.length === 0) {
        return { answer: "**Demo yanıt** — gerçek bir AI modeli kullanılmadı.\n\nBu soruyla ilgili erişebildiğiniz bir kayıt bulamadım.", sources: [] };
      }
      const top = records.slice(0, 5);
      return {
        answer:
          `**Demo yanıt** — gerçek bir AI modeli kullanılmadı; aşağıdaki liste sorunuza göre veritabanından seçilen kayıtlardır.\n\n` +
          top.map((r) => `- ${r.title}${r.date ? ` (${r.date})` : ""} [${r.ref}]`).join("\n"),
        sources: top.map((r) => r.ref),
      };
    }
    case "REPORT_GENERATE": {
      const t = ((p.report as { totals?: Record<string, number> })?.totals ?? {}) as Record<string, number>;
      return {
        summary: `Demo yorum: Bu dönemde ${t.completedTasks ?? 0} görev tamamlandı ve ${t.workLogs ?? 0} iş kaydı girildi.`,
        highlights: [`${t.completedTasks ?? 0} görev tamamlandı.`],
        risks: (t.overdueTasks ?? 0) > 0 ? [`${t.overdueTasks} görev gecikmede.`] : [],
        nextSteps: (t.openTasks ?? 0) > 0 ? [`Açık ${t.openTasks} görev önceliklendirilmeli.`] : [],
      };
    }
    case "MEETING_SUMMARY": {
      const m = (p.meeting ?? {}) as { title?: string; decisions?: string[]; notes?: { content: string }[] };
      const lines = (m.notes ?? []).flatMap((n) => sentences(n.content));
      return {
        summary: `Demo özet: "${m.title ?? "Toplantı"}" toplantısında ${m.decisions?.length ?? 0} karar ve ${m.notes?.length ?? 0} not kaydedildi.`,
        decisions: m.decisions ?? [],
        suggestedTasks: lines
          .filter((l) => /(hazırla|gönder|yapılacak|kontrol|ecek|acak|güncelle)/i.test(l))
          .slice(0, 5)
          .map((title) => ({ title: title.slice(0, 120), assigneeName: null, dueDate: null, priority: "MEDIUM" })),
      };
    }
    case "DAILY_INSIGHT": {
      const s = (p.stats ?? {}) as Record<string, number>;
      return {
        insight: `Demo değerlendirme: ${s.inProgress ?? 0} devam eden ve ${s.overdue ?? 0} geciken göreviniz var.${(s.overdue ?? 0) > 0 ? " Önce gecikenlere odaklanmanız önerilir." : ""}`,
      };
    }
    default:
      return {};
  }
}

function analyze(text: string, projects: string[], today: string) {
  const parts = sentences(text);
  const completed = parts.filter((s) => /(tamamladım|bitirdim|gerçekleştirdim|yaptım|tamamlandı|hazırladım|gönderdim|düzelttim|ekledim|ettim)/i.test(s));
  const pending = parts.filter((s) => /(bekliyorum|bekleniyor|dönüş|onay)/i.test(s));
  const todo = parts.filter((s) => /(gerekiyor|yapacağım|hazırlamam|yapılmalı|planlıyorum|yarın)/i.test(s));
  const tomorrow = dayKey(addDays(new Date(`${today}T12:00:00Z`), 1));
  const project = projects.find((name) => lower(text).includes(lower(name)) || lower(text).includes(lower(name.split(" ")[0])));
  return {
    title: (parts[0] ?? "Günlük çalışma").slice(0, 80),
    description: `Demo analiz (gerçek AI değil): ${completed.length} tamamlanan, ${pending.length} bekleyen iş.`,
    projectName: project ?? null,
    category: null,
    priority: todo.length > 0 ? "MEDIUM" : null,
    completedItems: completed.slice(0, 10),
    pendingItems: pending.slice(0, 10),
    suggestedTasks: todo.slice(0, 5).map((s) => ({ title: s.slice(0, 120), priority: "MEDIUM", dueDate: /yarın/i.test(s) ? tomorrow : null })),
    dates: todo.some((s) => /yarın/i.test(s)) ? [{ date: tomorrow, label: "Yarın" }] : [],
    meetings: parts.filter((s) => /toplantı/i.test(s)).slice(0, 3).map((s) => ({ title: s.slice(0, 120), date: today, participants: [] })),
  };
}
