import "server-only";
import { dailyInsightSchema } from "@/lib/validations/ai";
import { dayKey } from "@/lib/utils/dates";
import type { Actor } from "@/services/company.service";
import { getDashboard } from "@/services/dashboard.service";
import { peekCache, runAI } from "./ai.service";
import { buildUserMessage } from "./payload";

/**
 * Dashboard için günlük kısa değerlendirme. Kullanıcı başına günde bir kez üretilir (önbellek);
 * sayfa açılışında yalnızca önbellekten okunur, AI kendiliğinden çağrılmaz (maliyet kontrolü).
 */

const SYSTEM = `Sen bir çalışanın günlük iş durumunu değerlendiren kurumsal bir asistansın. Verilen gerçek verilere dayanarak Türkçe, 2-3 cümlelik, motive edici ama abartısız bir değerlendirme ve somut bir öneri yaz.
Veri uydurma. Görev adlarını kullanabilirsin. YALNIZCA şu JSON'u döndür: {"insight": string}`;

const key = (actor: Actor, now: Date) => ({ userId: actor.userId, day: dayKey(now) });

export async function cachedDailyInsight(actor: Actor, now = new Date()) {
  const hit = await peekCache(actor, "DAILY_INSIGHT", key(actor, now), dailyInsightSchema, now);
  return hit?.insight ?? null;
}

export async function generateDailyInsight(actor: Actor, now = new Date()) {
  const d = await getDashboard(actor, now);
  const payload = {
    today: dayKey(now),
    stats: d.stats,
    weeklyTotals: d.weeklyTotals,
    overdue: d.overdueTasks.slice(0, 5).map((t) => t.title),
    inProgress: d.inProgressTasks.slice(0, 5).map((t) => t.title),
    meetings: d.upcomingMeetings.slice(0, 3).map((m) => ({ title: m.title, startsAt: m.startsAt })),
  };
  const res = await runAI(actor, {
    operation: "DAILY_INSIGHT",
    system: SYSTEM,
    messages: [{ role: "user", content: buildUserMessage("Bugünkü durumumu değerlendir.", payload) }],
    schema: dailyInsightSchema,
    maxTokens: 300,
    temperature: 0.5,
    cacheKey: key(actor, now),
    cacheTtlHours: 24,
    now,
  });
  return { insight: res.data.insight!, demo: res.demo };
}
