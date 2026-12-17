import "server-only";
import { writeAudit } from "@/lib/audit";
import { assertNotDemoCompany } from "@/lib/demo/guard";
import { prisma } from "@/lib/db/prisma";
import { Errors } from "@/lib/errors";
import type { AIOperation, Prisma } from "@/lib/generated/prisma/client";
import { can, type Permission } from "@/lib/permissions/roles";
import { addDays, dayKey, startOfDay, zonedToUtc } from "@/lib/utils/dates";
import type { AIBudgetInput, ModelPriceInput } from "@/lib/validations/ai-admin";
import type { Actor, RequestMeta } from "@/services/company.service";
import { checkBudgetAlerts, COUNTED, monthRange, monthStart, resolvePrice } from "./budget";
import { getProvider } from "./provider";

/**
 * AI MALİYET YÖNETİMİ
 *
 * Yönetici ekranı yalnızca SAYILARI gösterir: istek, token, tahmini maliyet, hata türleri.
 * Prompt ve yanıt içerikleri hiçbir zaman kaydedilmez, dolayısıyla burada da yoktur.
 * Maliyetler, tanımlı fiyatlarla hesaplanan TAHMİNLERDİR; gerçek fatura sağlayıcının panelindedir.
 */

function assertCan(actor: Actor, permission: Permission) {
  if (!can(actor.role, permission)) throw Errors.forbidden();
}

const DEFAULT_BUDGET = { aiEnabled: true, monthlyBudgetUsd: 50, perUserDailyRequests: 100, perUserDailyTokens: 200_000, alertThresholdPercent: 80 };

async function budgetSettings(companyId: string) {
  const b = await prisma.aIUsageBudget.findUnique({ where: { companyId } });
  if (!b) return DEFAULT_BUDGET;
  return {
    aiEnabled: b.aiEnabled,
    monthlyBudgetUsd: Number(b.monthlyBudgetUsd),
    perUserDailyRequests: b.perUserDailyRequests,
    perUserDailyTokens: b.perUserDailyTokens,
    alertThresholdPercent: b.alertThresholdPercent,
  };
}
export type AIBudgetSettings = Awaited<ReturnType<typeof budgetSettings>>;

/** Son `count` ay ("YYYY-MM"), yeniden eskiye. */
export function recentMonths(now: Date, count = 6) {
  const out: string[] = [];
  let cursor = monthStart(now);
  for (let i = 0; i < count; i++) {
    out.push(dayKey(cursor).slice(0, 7));
    cursor = monthStart(addDays(cursor, -1));
  }
  return out;
}

const n = (v: unknown) => Number(v ?? 0);

export async function aiUsageOverview(actor: Actor, month: string | null, now = new Date()) {
  assertCan(actor, "ai:usage-read");
  const months = recentMonths(now);
  const key = month && months.includes(month) ? month : months[0];
  const { from, to } = monthRange(key);
  const c = actor.companyId;
  const inMonth = { companyId: c, createdAt: { gte: from, lt: to } };
  const counted: Prisma.AIUsageLogWhereInput = { ...inMonth, ...COUNTED };

  const [totals, byStatus, cachedHits, blocked, retried, unpriced, byOperation, byUser, byModel, errorCodes, recentErrors, daily, budget] =
    await Promise.all([
      prisma.aIUsageLog.aggregate({
        where: counted,
        _count: { _all: true },
        _sum: { promptTokens: true, completionTokens: true, totalTokens: true, estimatedCostUsd: true },
        _avg: { latencyMs: true },
      }),
      prisma.aIUsageLog.groupBy({ by: ["status"], where: counted, _count: { _all: true } }),
      prisma.aIUsageLog.count({ where: { ...inMonth, cached: true } }),
      prisma.aIUsageLog.count({ where: { ...inMonth, status: "BLOCKED" } }),
      prisma.aIUsageLog.count({ where: { ...counted, attempts: { gt: 1 } } }),
      prisma.aIUsageLog.groupBy({
        by: ["provider", "model"],
        where: { ...counted, estimatedCostUsd: null, totalTokens: { gt: 0 }, provider: { not: "mock" } },
        _count: { _all: true },
      }),
      prisma.aIUsageLog.groupBy({
        by: ["operation"],
        where: counted,
        _count: { _all: true },
        _sum: { totalTokens: true, estimatedCostUsd: true },
      }),
      prisma.aIUsageLog.groupBy({
        by: ["userId"],
        where: counted,
        _count: { _all: true },
        _sum: { totalTokens: true, estimatedCostUsd: true },
      }),
      prisma.aIUsageLog.groupBy({
        by: ["provider", "model"],
        where: counted,
        _count: { _all: true },
        _sum: { totalTokens: true, estimatedCostUsd: true },
      }),
      prisma.aIUsageLog.groupBy({
        by: ["status", "errorCode"],
        where: { ...inMonth, status: { in: ["ERROR", "BLOCKED"] } },
        _count: { _all: true },
      }),
      prisma.aIUsageLog.findMany({
        where: { ...inMonth, status: { in: ["ERROR", "BLOCKED"] } },
        orderBy: { createdAt: "desc" },
        take: 10,
        select: { id: true, operation: true, status: true, errorCode: true, attempts: true, latencyMs: true, createdAt: true, model: true, userId: true },
      }),
      prisma.$queryRaw<{ day: string; requests: number; tokens: bigint; cost: number }[]>`
        SELECT to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Europe/Istanbul', 'YYYY-MM-DD') AS day,
               count(*)::int AS requests,
               coalesce(sum("totalTokens"), 0)::bigint AS tokens,
               coalesce(sum("estimatedCostUsd"), 0)::float8 AS cost
        FROM ai_usage_logs
        WHERE "companyId" = ${c} AND "createdAt" >= ${from} AND "createdAt" < ${to}
          AND status IN ('SUCCESS', 'ERROR') AND cached = false
        GROUP BY 1`,
      budgetSettings(c),
    ]);

  // Kişi adları yalnızca bu şirketin üyelerinden çözülür.
  const userIds = [...new Set([...byUser.map((u) => u.userId), ...recentErrors.map((e) => e.userId)].filter((id): id is string => Boolean(id)))];
  const members = await prisma.companyMember.findMany({
    where: { companyId: c, userId: { in: userIds } },
    select: { userId: true, role: true, status: true, user: { select: { name: true, image: true } } },
  });
  const memberOf = new Map(members.map((m) => [m.userId, m]));
  const nameOf = (id: string | null) => (id ? (memberOf.get(id)?.user.name ?? "Şirketten ayrılmış kullanıcı") : "Silinmiş kullanıcı");

  // Günlük seri: ayın her günü (bugünden sonrası boş bırakılmaz, sıfır gösterilir; geçerli ayda bugüne kadar).
  const byDay = new Map(daily.map((d) => [d.day, d]));
  const series: { key: string; label: string; requests: number; tokens: number; cost: number }[] = [];
  const lastDay = to > now ? startOfDay(now) : addDays(to, -1);
  for (let d = from; d <= lastDay; d = addDays(d, 1)) {
    const k = dayKey(d);
    const row = byDay.get(k);
    series.push({ key: k, label: String(Number(k.slice(8))), requests: row?.requests ?? 0, tokens: Number(row?.tokens ?? 0), cost: Number((row?.cost ?? 0).toFixed(4)) });
  }

  const costUsd = n(totals._sum.estimatedCostUsd);
  const statusCount = (s: string) => byStatus.find((b) => b.status === s)?._count._all ?? 0;
  const isCurrent = key === months[0];

  return {
    month: key,
    months,
    isCurrentMonth: isCurrent,
    budget,
    budgetUsedPercent: budget.monthlyBudgetUsd > 0 ? (costUsd / budget.monthlyBudgetUsd) * 100 : 0,
    totals: {
      requests: totals._count._all,
      success: statusCount("SUCCESS"),
      errors: statusCount("ERROR"),
      cachedHits,
      blocked,
      retried,
      promptTokens: n(totals._sum.promptTokens),
      completionTokens: n(totals._sum.completionTokens),
      totalTokens: n(totals._sum.totalTokens),
      costUsd,
      avgLatencyMs: totals._avg.latencyMs === null ? null : Math.round(totals._avg.latencyMs),
    },
    unpriced: unpriced.map((u) => ({ provider: u.provider, model: u.model, requests: u._count._all })),
    series,
    byOperation: byOperation
      .map((o) => ({ operation: o.operation as AIOperation, requests: o._count._all, tokens: n(o._sum.totalTokens), costUsd: n(o._sum.estimatedCostUsd) }))
      .sort((a, b) => b.tokens - a.tokens),
    byUser: byUser
      .map((u) => {
        const m = u.userId ? memberOf.get(u.userId) : undefined;
        return {
          userId: u.userId,
          name: nameOf(u.userId),
          image: m?.user.image ?? null,
          role: m?.role ?? null,
          disabled: m?.status === "DISABLED",
          requests: u._count._all,
          tokens: n(u._sum.totalTokens),
          costUsd: n(u._sum.estimatedCostUsd),
        };
      })
      .sort((a, b) => b.costUsd - a.costUsd || b.tokens - a.tokens)
      .slice(0, 50),
    byModel: byModel
      .map((m) => ({ provider: m.provider, model: m.model, requests: m._count._all, tokens: n(m._sum.totalTokens), costUsd: n(m._sum.estimatedCostUsd) }))
      .sort((a, b) => b.requests - a.requests),
    errorCodes: errorCodes
      .map((e) => ({ status: e.status, errorCode: e.errorCode ?? "unknown", count: e._count._all }))
      .sort((a, b) => b.count - a.count),
    recentErrors: recentErrors.map((e) => ({ ...e, userName: nameOf(e.userId) })),
  };
}
export type AIUsageOverview = Awaited<ReturnType<typeof aiUsageOverview>>;

/** Kullanıcının kendi AI kullanımı (limitlerle birlikte). Tüm çalışanlar görebilir. */
export async function myAiUsage(actor: Actor, now = new Date()) {
  assertCan(actor, "ai:use");
  const mine = { companyId: actor.companyId, userId: actor.userId, ...COUNTED };
  const [today, month, cachedThisMonth, budget] = await Promise.all([
    prisma.aIUsageLog.aggregate({ where: { ...mine, createdAt: { gte: startOfDay(now) } }, _count: { _all: true }, _sum: { totalTokens: true } }),
    prisma.aIUsageLog.groupBy({
      by: ["operation"],
      where: { ...mine, createdAt: { gte: monthStart(now) } },
      _count: { _all: true },
      _sum: { totalTokens: true },
    }),
    prisma.aIUsageLog.count({ where: { companyId: actor.companyId, userId: actor.userId, cached: true, createdAt: { gte: monthStart(now) } } }),
    budgetSettings(actor.companyId),
  ]);
  return {
    aiEnabled: budget.aiEnabled,
    today: {
      requests: today._count._all,
      tokens: n(today._sum.totalTokens),
      requestLimit: budget.perUserDailyRequests,
      tokenLimit: budget.perUserDailyTokens,
    },
    month: {
      requests: month.reduce((s, m) => s + m._count._all, 0),
      tokens: month.reduce((s, m) => s + n(m._sum.totalTokens), 0),
      cachedHits: cachedThisMonth,
      byOperation: month
        .map((m) => ({ operation: m.operation as AIOperation, requests: m._count._all, tokens: n(m._sum.totalTokens) }))
        .sort((a, b) => b.requests - a.requests),
    },
  };
}
export type MyAIUsage = Awaited<ReturnType<typeof myAiUsage>>;

export async function updateAiBudget(actor: Actor, input: AIBudgetInput, meta: RequestMeta = {}, now = new Date()) {
  assertCan(actor, "ai:budget-manage");
  // Demo limitleri ücretsiz sağlayıcı kotasını korur; ziyaretçi kaldıramaz.
  await assertNotDemoCompany(actor.companyId, "Demo şirketinin AI bütçesi ve limitleri değiştirilemez.");
  const before = await budgetSettings(actor.companyId);
  const changed = Object.fromEntries(
    Object.entries(input).filter(([k, v]) => v !== undefined && before[k as keyof typeof before] !== v),
  ) as Partial<AIBudgetSettings>;
  if (Object.keys(changed).length === 0) return before;

  // Bütçe veya eşik değişirse bu ayın uyarıları yeniden değerlendirilir (yeni eşiğe göre tekrar gönderilebilir).
  const resetAlerts = "monthlyBudgetUsd" in changed || "alertThresholdPercent" in changed;
  await prisma.$transaction(async (tx) => {
    await tx.aIUsageBudget.upsert({
      where: { companyId: actor.companyId },
      create: { companyId: actor.companyId, ...before, ...changed },
      update: { ...changed, ...(resetAlerts ? { lastAlertSentAt: null, limitAlertSentAt: null } : {}) },
    });
    await writeAudit(
      {
        companyId: actor.companyId,
        actorId: actor.userId,
        action: "ai.budget-update",
        entityType: "AIUsageBudget",
        entityId: actor.companyId,
        metadata: {
          from: Object.fromEntries(Object.keys(changed).map((k) => [k, before[k as keyof typeof before]])),
          to: changed,
        } as Prisma.InputJsonValue,
        ...meta,
      },
      tx,
    );
  });
  if (resetAlerts) await checkBudgetAlerts(actor.companyId, now);
  return budgetSettings(actor.companyId);
}

/** Fiyat tablosu görünümü: şirketin kullandığı/kullanacağı modeller ve geçerli fiyatları. */
export async function listModelPrices(actor: Actor, now = new Date()) {
  assertCan(actor, "ai:usage-read");
  const since = monthStart(addDays(monthStart(now), -150));
  const [used, ownPrices] = await Promise.all([
    prisma.aIUsageLog.groupBy({ by: ["provider", "model"], where: { companyId: actor.companyId, createdAt: { gte: since } } }),
    prisma.aIModelPrice.findMany({
      where: { companyId: actor.companyId },
      orderBy: [{ provider: "asc" }, { model: "asc" }, { effectiveFrom: "desc" }],
      select: { id: true, provider: true, model: true, inputPricePer1MUsd: true, outputPricePer1MUsd: true, effectiveFrom: true, createdAt: true },
    }),
  ]);
  const active = getProvider();
  const keys = new Map<string, { provider: string; model: string }>();
  const add = (provider: string, model: string) => keys.set(`${provider}|${model}`, { provider, model });
  if (active && !active.demo) add(active.name, active.model);
  for (const u of used) if (u.provider !== "mock") add(u.provider, u.model);
  for (const p of ownPrices) add(p.provider, p.model);

  const models = await Promise.all(
    [...keys.values()].map(async ({ provider, model }) => {
      const price = await resolvePrice(actor.companyId, provider, model, now);
      return {
        provider,
        model,
        active: Boolean(active && active.name === provider && active.model === model),
        price: price
          ? { input: Number(price.inputPricePer1MUsd), output: Number(price.outputPricePer1MUsd), effectiveFrom: price.effectiveFrom, source: price.source }
          : null,
      };
    }),
  );
  models.sort((a, b) => Number(b.active) - Number(a.active) || a.provider.localeCompare(b.provider) || a.model.localeCompare(b.model));
  return {
    models,
    history: ownPrices.map((p) => ({ ...p, inputPricePer1MUsd: Number(p.inputPricePer1MUsd), outputPricePer1MUsd: Number(p.outputPricePer1MUsd) })),
  };
}

/**
 * Şirkete özel model fiyatı tanımlar (aynı gün için tekrar girilirse günceller) ve fiyatın geçerli olduğu
 * aralıktaki kullanım kayıtlarının TAHMİNİ maliyetini yeniden hesaplar: [effectiveFrom, şirketin bir sonraki fiyatı).
 */
export async function setModelPrice(actor: Actor, input: ModelPriceInput, meta: RequestMeta = {}, now = new Date()) {
  assertCan(actor, "ai:budget-manage");
  await assertNotDemoCompany(actor.companyId, "Demo şirketinde model fiyatı tanımlanamaz.");
  if (input.effectiveFrom > dayKey(now)) throw Errors.validation("Geçerlilik tarihi gelecekte olamaz.");
  const effectiveFrom = zonedToUtc(`${input.effectiveFrom}T00:00`);
  const c = actor.companyId;
  const inPrice = input.inputPricePer1MUsd.toFixed(4);
  const outPrice = input.outputPricePer1MUsd.toFixed(4);

  const recalculated = await prisma.$transaction(async (tx) => {
    const price = await tx.aIModelPrice.upsert({
      where: { companyId_provider_model_effectiveFrom: { companyId: c, provider: input.provider, model: input.model, effectiveFrom } },
      create: { companyId: c, provider: input.provider, model: input.model, inputPricePer1MUsd: inPrice, outputPricePer1MUsd: outPrice, effectiveFrom },
      update: { inputPricePer1MUsd: inPrice, outputPricePer1MUsd: outPrice },
      select: { id: true },
    });
    const next = await tx.aIModelPrice.findFirst({
      where: { companyId: c, provider: input.provider, model: input.model, effectiveFrom: { gt: effectiveFrom } },
      orderBy: { effectiveFrom: "asc" },
      select: { effectiveFrom: true },
    });
    const until = next?.effectiveFrom ?? new Date("9999-12-31T00:00:00Z");
    const count = await tx.$executeRaw`
      UPDATE ai_usage_logs
      SET "estimatedCostUsd" = round(("promptTokens"::numeric * ${inPrice}::numeric + "completionTokens"::numeric * ${outPrice}::numeric) / 1000000, 6)
      WHERE "companyId" = ${c} AND provider = ${input.provider} AND model = ${input.model}
        AND cached = false AND status IN ('SUCCESS', 'ERROR')
        AND "createdAt" >= ${effectiveFrom} AND "createdAt" < ${until}`;
    await writeAudit(
      {
        companyId: c,
        actorId: actor.userId,
        action: "ai.price-set",
        entityType: "AIModelPrice",
        entityId: price.id,
        metadata: { provider: input.provider, model: input.model, input: Number(inPrice), output: Number(outPrice), effectiveFrom: input.effectiveFrom, recalculated: count },
        ...meta,
      },
      tx,
    );
    return count;
  });
  await checkBudgetAlerts(c, now);
  return { recalculated };
}
