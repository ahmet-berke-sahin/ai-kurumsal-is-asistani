import "server-only";
import { createHash } from "node:crypto";
import type { ZodType } from "zod";
import { prisma } from "@/lib/db/prisma";
import { AppError, Errors } from "@/lib/errors";
import { Prisma, type AIOperation } from "@/lib/generated/prisma/client";
import { can } from "@/lib/permissions/roles";
import { dayKey, startOfDay, zonedToUtc } from "@/lib/utils/dates";
import type { Actor } from "@/services/company.service";
import { parseModelJson } from "./payload";
import { getProvider } from "./provider";
import { withRetry, type RetryOptions } from "./retry";
import { ProviderError, type ChatMessage, type Usage } from "./types";

/**
 * Merkezi AI servisi. Tüm AI özellikleri (iş analizi, asistan, raporlar…) buradan geçer:
 *  1. yetki (ai:use) ve şirketin AI ayarı kontrolü
 *  2. kullanıcı günlük istek/token limiti ve şirket aylık bütçe kontrolü
 *  3. önbellek (aynı girdi tekrar analiz edilmez)
 *  4. yeniden deneme (geçici hatalarda backoff + jitter)
 *  5. çıktının Zod ile doğrulanması (geçersiz çıktı veritabanına yazılmaz)
 *  6. gerçek token metrikleriyle kullanım kaydı ve TAHMİNİ maliyet
 * Prompt ve yanıt içerikleri loglara yazılmaz.
 */

export type RunOptions<T> = {
  operation: AIOperation;
  system: string;
  messages: ChatMessage[];
  /** Verilirse yanıt JSON olarak istenir ve bu şemayla doğrulanır. */
  schema?: ZodType<T>;
  maxTokens?: number;
  temperature?: number;
  /** Verilirse sonuç bu anahtarla önbelleğe alınır (anahtar hash'lenir). */
  cacheKey?: unknown;
  cacheTtlHours?: number;
  now?: Date;
};

export type RunResult<T> = { data: T; usageLogId: string; provider: string; model: string; demo: boolean; cached: boolean };

let retryOptions: RetryOptions = {};
/** Yalnızca testler: beklemeleri kısaltmak için. */
export function setRetryOptionsForTests(opts: RetryOptions) {
  retryOptions = opts;
}

export const hashKey = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");

function monthStart(now: Date) {
  return zonedToUtc(`${dayKey(now).slice(0, 7)}-01T00:00`);
}

/** Model fiyatı tablodan okunur (kodda sabit fiyat yok). Fiyat tanımlı değilse maliyet null kalır. */
export async function estimateCost(provider: string, model: string, usage: Usage, at = new Date()) {
  const price = await prisma.aIModelPrice.findFirst({
    where: { provider, model, effectiveFrom: { lte: at } },
    orderBy: { effectiveFrom: "desc" },
  });
  if (!price) return null;
  const cost = (usage.promptTokens * Number(price.inputPricePer1MUsd) + usage.completionTokens * Number(price.outputPricePer1MUsd)) / 1_000_000;
  return new Prisma.Decimal(cost.toFixed(6));
}

/** Kullanıcının bugünkü ve şirketin bu ayki kullanımı (limit kontrolü ve arayüz için). */
export async function usageSnapshot(actor: Actor, now = new Date()) {
  const budget = await prisma.aIUsageBudget.findUnique({ where: { companyId: actor.companyId } });
  const counted = { status: { in: ["SUCCESS", "ERROR"] as ("SUCCESS" | "ERROR")[] }, cached: false };
  const [today, month] = await Promise.all([
    prisma.aIUsageLog.aggregate({
      where: { companyId: actor.companyId, userId: actor.userId, createdAt: { gte: startOfDay(now) }, ...counted },
      _count: { _all: true },
      _sum: { totalTokens: true },
    }),
    prisma.aIUsageLog.aggregate({
      where: { companyId: actor.companyId, createdAt: { gte: monthStart(now) }, ...counted },
      _sum: { estimatedCostUsd: true },
    }),
  ]);
  return {
    aiEnabled: budget?.aiEnabled ?? true,
    todayRequests: today._count._all,
    todayTokens: today._sum.totalTokens ?? 0,
    perUserDailyRequests: budget?.perUserDailyRequests ?? 100,
    perUserDailyTokens: budget?.perUserDailyTokens ?? 200_000,
    monthCostUsd: Number(month._sum.estimatedCostUsd ?? 0),
    monthlyBudgetUsd: Number(budget?.monthlyBudgetUsd ?? 50),
  };
}

async function logUsage(data: Prisma.AIUsageLogUncheckedCreateInput) {
  const row = await prisma.aIUsageLog.create({ data, select: { id: true } });
  return row.id;
}

/**
 * Önbellekte sonuç varsa AI'yı ÇAĞIRMADAN döndürür (sayfa açılışında maliyetsiz gösterim için).
 * Anahtar, runAI ile aynı biçimde hesaplanır.
 */
export async function peekCache<T>(actor: Actor, operation: AIOperation, cacheKey: unknown, schema: ZodType<T>, now = new Date()): Promise<T | null> {
  const provider = getProvider();
  if (!provider) return null;
  const inputHash = hashKey({ op: operation, provider: provider.name, model: provider.model, key: cacheKey });
  const hit = await prisma.aIAnalysisCache.findUnique({
    where: { companyId_operation_inputHash: { companyId: actor.companyId, operation, inputHash } },
  });
  if (!hit || hit.expiresAt <= now) return null;
  const parsed = schema.safeParse(hit.output);
  return parsed.success ? parsed.data : null;
}

export async function runAI<T>(actor: Actor, opts: RunOptions<T>): Promise<RunResult<T>> {
  const now = opts.now ?? new Date();
  if (!can(actor.role, "ai:use")) throw Errors.forbidden("Yapay zekâ özelliklerini kullanma yetkiniz yok.");

  const provider = getProvider();
  if (!provider) throw new AppError("AI_NOT_CONFIGURED", "Yapay zekâ sağlayıcısı yapılandırılmadı. Yöneticinizle iletişime geçin.");

  const base = { companyId: actor.companyId, userId: actor.userId, provider: provider.name, model: provider.model, operation: opts.operation };

  // 1-2) Şirket ayarı, kullanıcı limitleri, aylık bütçe
  const usage = await usageSnapshot(actor, now);
  const block = async (errorCode: string, error: AppError) => {
    await logUsage({ ...base, status: "BLOCKED", errorCode });
    throw error;
  };
  if (!usage.aiEnabled) await block("disabled", new AppError("AI_DISABLED", "Yapay zekâ özellikleri şirketiniz için kapatılmış."));
  if (usage.todayRequests >= usage.perUserDailyRequests || usage.todayTokens >= usage.perUserDailyTokens) {
    await block("user_daily_limit", new AppError("AI_LIMIT_EXCEEDED", "Günlük yapay zekâ kullanım limitinize ulaştınız. Yarın tekrar deneyebilirsiniz."));
  }
  if (usage.monthCostUsd >= usage.monthlyBudgetUsd) {
    await block("monthly_budget", new AppError("AI_LIMIT_EXCEEDED", "Şirketin aylık yapay zekâ bütçesi doldu. Yöneticinizle iletişime geçin."));
  }

  // 3) Önbellek
  const inputHash = opts.cacheKey !== undefined ? hashKey({ op: opts.operation, provider: provider.name, model: provider.model, key: opts.cacheKey }) : null;
  if (inputHash) {
    const hit = await prisma.aIAnalysisCache.findUnique({
      where: { companyId_operation_inputHash: { companyId: actor.companyId, operation: opts.operation, inputHash } },
    });
    if (hit && hit.expiresAt > now) {
      const parsed = opts.schema ? opts.schema.safeParse(hit.output) : { success: true as const, data: hit.output as T };
      if (parsed.success) {
        const usageLogId = await logUsage({ ...base, status: "SUCCESS", cached: true, estimatedCostUsd: 0 });
        return { data: parsed.data, usageLogId, provider: provider.name, model: provider.model, demo: Boolean(provider.demo), cached: true };
      }
    }
  }

  // 4) Sağlayıcı çağrısı
  const started = Date.now();
  let result;
  try {
    ({ value: result } = await withRetry(
      () =>
        provider.generate({
          operation: opts.operation,
          system: opts.system,
          messages: opts.messages,
          json: Boolean(opts.schema),
          maxTokens: opts.maxTokens ?? 1200,
          temperature: opts.temperature ?? 0.2,
        }),
      retryOptions,
    ));
  } catch (err) {
    const kind = err instanceof ProviderError ? err.kind : "unknown";
    await logUsage({ ...base, status: "ERROR", errorCode: kind, latencyMs: Date.now() - started });
    if (!(err instanceof ProviderError)) console.error("[ai] beklenmeyen hata", opts.operation);
    throw new AppError("AI_UNAVAILABLE", providerMessage(kind));
  }

  const latencyMs = Date.now() - started;
  const cost = await estimateCost(provider.name, provider.model, result.usage, now);
  const metrics = {
    promptTokens: result.usage.promptTokens,
    completionTokens: result.usage.completionTokens,
    totalTokens: result.usage.totalTokens,
    estimatedCostUsd: cost,
    latencyMs,
  };

  // 5) Doğrulama — geçersiz çıktı kaydedilmez (harcanan token yine de kayda geçer)
  let data: T;
  if (opts.schema) {
    let json: unknown;
    try {
      json = parseModelJson(result.text);
    } catch {
      json = undefined;
    }
    const parsed = json === undefined ? null : opts.schema.safeParse(json);
    if (!parsed?.success) {
      await logUsage({ ...base, ...metrics, status: "ERROR", errorCode: "invalid_output" });
      throw new AppError("AI_INVALID_OUTPUT", "Yapay zekâ geçerli bir yanıt üretemedi. Lütfen tekrar deneyin.");
    }
    data = parsed.data;
  } else {
    data = result.text.trim() as T;
  }

  // 6) Kayıt + önbellek
  const usageLogId = await logUsage({ ...base, ...metrics, status: "SUCCESS" });
  if (inputHash) {
    const expiresAt = new Date(now.getTime() + (opts.cacheTtlHours ?? 24 * 7) * 3_600_000);
    const output = data as Prisma.InputJsonValue;
    await prisma.aIAnalysisCache.upsert({
      where: { companyId_operation_inputHash: { companyId: actor.companyId, operation: opts.operation, inputHash } },
      create: { companyId: actor.companyId, operation: opts.operation, inputHash, output, provider: provider.name, model: provider.model, expiresAt },
      update: { output, provider: provider.name, model: provider.model, expiresAt, createdAt: now },
    });
  }
  return { data, usageLogId, provider: provider.name, model: provider.model, demo: Boolean(provider.demo), cached: false };
}

function providerMessage(kind: string) {
  switch (kind) {
    case "rate_limit":
      return "Yapay zekâ servisi şu anda yoğun. Lütfen birkaç saniye sonra tekrar deneyin.";
    case "quota":
      return "Yapay zekâ servisinin kullanım kotası doldu. Yöneticinizle iletişime geçin.";
    case "auth":
      return "Yapay zekâ servisine bağlanılamadı (yapılandırma hatası). Yöneticinizle iletişime geçin.";
    case "timeout":
      return "Yapay zekâ servisi zamanında yanıt vermedi. Lütfen tekrar deneyin.";
    default:
      return "Yapay zekâ servisi şu anda kullanılamıyor. Diğer özellikleri kullanmaya devam edebilirsiniz.";
  }
}
