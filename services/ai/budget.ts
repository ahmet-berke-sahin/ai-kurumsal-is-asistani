import "server-only";
import { prisma } from "@/lib/db/prisma";
import { fmt } from "@/lib/format";
import { Prisma } from "@/lib/generated/prisma/client";
import { addDays, dayKey, zonedToUtc } from "@/lib/utils/dates";
import { notify } from "@/services/notification.service";
import type { Usage } from "./types";

/**
 * AI BÜTÇESİ VE FİYATLAR
 *
 * - Maliyet, `ai_model_prices` tablosundaki fiyattan TAHMİN edilir (gerçek fatura değildir).
 * - Bir an için önce şirketin o tarihte yürürlükteki fiyatı, yoksa sistem varsayılanı (companyId boş)
 *   kullanılır. Hiç fiyat yoksa maliyet uydurulmaz (null) ve yöneticiye "fiyatlandırılamayan kullanım" gösterilir.
 * - Aylık toplam, bütçe eşiğini geçince yöneticilere ayda bir kez uyarı, bütçe dolunca ayrıca bir uyarı gider.
 */

/** "Sayılan" kullanım: sağlayıcıya gerçekten giden istekler (önbellek ve engellenenler hariç). */
export const COUNTED = { status: { in: ["SUCCESS", "ERROR"] as ("SUCCESS" | "ERROR")[] }, cached: false } as const;

/** İstanbul saatine göre ayın başı. */
export function monthStart(now: Date) {
  return zonedToUtc(`${dayKey(now).slice(0, 7)}-01T00:00`);
}

/** "YYYY-MM" ayının [başlangıç, sonraki ayın başı) aralığı (İstanbul). */
export function monthRange(key: string) {
  const from = zonedToUtc(`${key}-01T00:00`);
  const to = monthStart(addDays(from, 32));
  return { from, to };
}

/** O anda geçerli fiyat: önce şirketin o tarihte yürürlükteki fiyatı, yoksa sistem varsayılanı. */
export async function resolvePrice(companyId: string, provider: string, model: string, at: Date) {
  const where = { provider, model, effectiveFrom: { lte: at } };
  const orderBy = { effectiveFrom: "desc" as const };
  const own = await prisma.aIModelPrice.findFirst({ where: { ...where, companyId }, orderBy });
  if (own) return Object.assign(own, { source: "company" as const });
  const system = await prisma.aIModelPrice.findFirst({ where: { ...where, companyId: null }, orderBy });
  return system ? Object.assign(system, { source: "system" as const }) : null;
}

export function costOf(usage: Pick<Usage, "promptTokens" | "completionTokens">, price: { inputPricePer1MUsd: Prisma.Decimal | number; outputPricePer1MUsd: Prisma.Decimal | number }) {
  const cost = (usage.promptTokens * Number(price.inputPricePer1MUsd) + usage.completionTokens * Number(price.outputPricePer1MUsd)) / 1_000_000;
  return new Prisma.Decimal(cost.toFixed(6));
}

/** Tahmini maliyet; fiyat tanımlı değilse null. */
export async function estimateCost(companyId: string, provider: string, model: string, usage: Usage, at = new Date()) {
  const price = await resolvePrice(companyId, provider, model, at);
  return price ? costOf(usage, price) : null;
}

export async function monthCostUsd(companyId: string, now: Date) {
  const agg = await prisma.aIUsageLog.aggregate({
    where: { companyId, createdAt: { gte: monthStart(now) }, ...COUNTED },
    _sum: { estimatedCostUsd: true },
  });
  return Number(agg._sum.estimatedCostUsd ?? 0);
}

const usd = fmt.usd;

/**
 * Bütçe uyarıları. Aynı ay içinde her uyarı türü yalnızca bir kez gönderilir; eşzamanlı isteklerde
 * çift bildirim olmaması için gönderim hakkı koşullu `updateMany` ile "kapılır".
 * @returns gönderilen uyarı türü (yoksa null)
 */
export async function checkBudgetAlerts(companyId: string, now = new Date()): Promise<"limit" | "threshold" | null> {
  const budget = await prisma.aIUsageBudget.findUnique({ where: { companyId } });
  if (!budget) return null;
  const limit = Number(budget.monthlyBudgetUsd);
  if (limit <= 0) return null;
  const spent = await monthCostUsd(companyId, now);
  const pct = (spent / limit) * 100;
  const since = monthStart(now);
  const notSentThisMonth = (field: "limitAlertSentAt" | "lastAlertSentAt") => ({ OR: [{ [field]: null }, { [field]: { lt: since } }] });

  let kind: "limit" | "threshold" | null = null;
  if (pct >= 100) {
    // Bütçe doldu: eşik uyarısı da bu ay için gönderilmiş sayılır (iki bildirim üst üste gitmez).
    const claimed = await prisma.aIUsageBudget.updateMany({
      where: { companyId, ...notSentThisMonth("limitAlertSentAt") },
      data: { limitAlertSentAt: now, lastAlertSentAt: now },
    });
    if (claimed.count === 1) kind = "limit";
  } else if (pct >= budget.alertThresholdPercent) {
    const claimed = await prisma.aIUsageBudget.updateMany({
      where: { companyId, ...notSentThisMonth("lastAlertSentAt") },
      data: { lastAlertSentAt: now },
    });
    if (claimed.count === 1) kind = "threshold";
  }
  if (!kind) return null;

  const admins = await prisma.companyMember.findMany({
    where: { companyId, role: "ADMIN", status: "ACTIVE" },
    select: { userId: true },
  });
  const title =
    kind === "limit"
      ? "Yapay zekâ aylık bütçesi doldu"
      : `Yapay zekâ bütçesi: %${Math.floor(pct)} kullanıldı`;
  const body =
    kind === "limit"
      ? `Bu ay tahmini ${usd(spent)} harcandı (bütçe ${usd(limit)}). Yeni AI istekleri ay sonuna kadar engellenir; bütçeyi artırabilirsiniz.`
      : `Bu ay tahmini ${usd(spent)} / ${usd(limit)} harcandı. Uyarı eşiği: %${budget.alertThresholdPercent}.`;
  for (const a of admins) {
    await notify({ userId: a.userId, companyId, type: "AI_BUDGET_WARNING", title, body, link: "/sirket/yapay-zeka" });
  }
  return kind;
}
