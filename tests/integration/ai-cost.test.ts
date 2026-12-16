import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { AppError } from "@/lib/errors";
import type { Prisma } from "@/lib/generated/prisma/client";
import { listAuditLogs } from "@/services/admin.service";
import { runAI, setRetryOptionsForTests } from "@/services/ai/ai.service";
import { checkBudgetAlerts, estimateCost } from "@/services/ai/budget";
import { setProviderForTests } from "@/services/ai/provider";
import { ProviderError, type AIProvider, type GenerateRequest, type GenerateResult } from "@/services/ai/types";
import { aiUsageOverview, listModelPrices, myAiUsage, setModelPrice, updateAiBudget } from "@/services/ai/usage.service";
import { createCompany, type Actor } from "@/services/company.service";
import { updatePreferences } from "@/services/notification.service";
import { actorFor, addMember, createUser, resetDatabase } from "../support/db";

/**
 * Aşama 6 — AI maliyet yönetimi: deneme sayısı, şirkete özel fiyatlar ve yeniden hesaplama,
 * bütçe uyarıları, bütçe/limit ayarları, kullanım raporu ve yetkiler.
 */

const NOW = new Date("2026-12-16T09:00:00Z"); // İstanbul 12:00
const usage = { promptTokens: 1000, completionTokens: 500, totalTokens: 1500 };

class FakeProvider implements AIProvider {
  readonly name = "gemini";
  readonly model = "test-model";
  calls = 0;
  constructor(private impl: (call: number) => Promise<GenerateResult>) {}
  async generate(req: GenerateRequest) {
    expect(req.messages.length).toBeGreaterThan(0);
    this.calls++;
    return this.impl(this.calls);
  }
}
const okProvider = () => new FakeProvider(async () => ({ text: JSON.stringify({ ok: true }), usage }));
const simple = { operation: "DAILY_INSIGHT" as const, system: "t", messages: [{ role: "user" as const, content: "x" }], schema: z.object({ ok: z.boolean() }) };

async function code(promise: Promise<unknown>) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(AppError);
  return (error as AppError).code;
}

function log(actor: Actor, data: Partial<Prisma.AIUsageLogUncheckedCreateInput> = {}) {
  return prisma.aIUsageLog.create({
    data: {
      companyId: actor.companyId,
      userId: actor.userId,
      provider: "gemini",
      model: "test-model",
      operation: "ASSISTANT_CHAT",
      status: "SUCCESS",
      ...usage,
      createdAt: NOW,
      ...data,
    },
  });
}

let admin: Actor;
let admin2: Actor;
let manager: Actor;
let emp: Actor;
let other: Actor;

beforeEach(async () => {
  await resetDatabase();
  const a = await createUser("Selin Admin");
  const company = await createCompany(a.id, { name: "Nova" });
  admin = await actorFor(a.id, company.id);
  admin2 = await addMember((await createUser("İkinci Admin")).id, company.id, "ADMIN");
  manager = await addMember((await createUser("Mert Yönetici")).id, company.id, "MANAGER");
  emp = await addMember((await createUser("Burak Çalışan")).id, company.id, "EMPLOYEE");
  const o = await createUser("Diğer Admin");
  other = await actorFor(o.id, (await createCompany(o.id, { name: "Rakip" })).id);
  setRetryOptionsForTests({ sleep: async () => {} });
});

afterEach(() => {
  setProviderForTests(undefined);
  setRetryOptionsForTests({});
});

describe("Deneme sayısı", () => {
  it("geçici hatadan sonra başarılı istekte deneme sayısı kaydedilir", async () => {
    setProviderForTests(
      new FakeProvider(async (call) => {
        if (call === 1) throw new ProviderError("unavailable", 503);
        return { text: JSON.stringify({ ok: true }), usage };
      }),
    );
    const res = await runAI(emp, { ...simple, now: NOW });
    expect(await prisma.aIUsageLog.findUniqueOrThrow({ where: { id: res.usageLogId } })).toMatchObject({ status: "SUCCESS", attempts: 2 });
  });

  it("tüm denemeler başarısız olursa hata kaydı deneme sayısını taşır", async () => {
    setProviderForTests(new FakeProvider(async () => { throw new ProviderError("timeout"); }));
    expect(await code(runAI(emp, { ...simple, now: NOW }))).toBe("AI_UNAVAILABLE");
    expect(await prisma.aIUsageLog.findFirstOrThrow({ where: { status: "ERROR" } })).toMatchObject({ errorCode: "timeout", attempts: 3 });
  });

  it("kota hatası tekrar denenmez (1 deneme)", async () => {
    setProviderForTests(new FakeProvider(async () => { throw new ProviderError("quota", 429); }));
    await code(runAI(emp, { ...simple, now: NOW }));
    expect(await prisma.aIUsageLog.findFirstOrThrow({ where: { status: "ERROR" } })).toMatchObject({ errorCode: "quota", attempts: 1 });
  });
});

describe("Model fiyatları", () => {
  it("o tarihte şirket fiyatı varsa o, yoksa sistem varsayılanı kullanılır; başka şirket etkilenmez", async () => {
    await prisma.aIModelPrice.create({ data: { provider: "gemini", model: "test-model", inputPricePer1MUsd: 1, outputPricePer1MUsd: 2, effectiveFrom: new Date("2026-01-01") } });
    await setModelPrice(admin, { provider: "gemini", model: "test-model", inputPricePer1MUsd: 10, outputPricePer1MUsd: 20, effectiveFrom: "2026-12-10" }, {}, NOW);

    const before = await estimateCost(admin.companyId, "gemini", "test-model", usage, new Date("2026-12-05T09:00:00Z"));
    const after = await estimateCost(admin.companyId, "gemini", "test-model", usage, NOW);
    const otherCompany = await estimateCost(other.companyId, "gemini", "test-model", usage, NOW);
    expect(Number(before)).toBeCloseTo(0.002, 6); // sistem: 1000×1 + 500×2
    expect(Number(after)).toBeCloseTo(0.02, 6); // şirket: 1000×10 + 500×20
    expect(Number(otherCompany)).toBeCloseTo(0.002, 6);
  });

  it("fiyat girilince geçerlilik tarihinden sonraki kayıtların maliyeti yeniden hesaplanır (önceki, önbellek ve başka şirket hariç)", async () => {
    const early = await log(emp, { createdAt: new Date("2026-12-01T09:00:00Z") });
    const late = await log(emp, { createdAt: new Date("2026-12-12T09:00:00Z") });
    const cached = await log(emp, { createdAt: new Date("2026-12-12T09:00:00Z"), cached: true, estimatedCostUsd: 0, promptTokens: 0, completionTokens: 0, totalTokens: 0 });
    const foreign = await log(other, { createdAt: new Date("2026-12-12T09:00:00Z") });

    const res = await setModelPrice(admin, { provider: "gemini", model: "test-model", inputPricePer1MUsd: 1, outputPricePer1MUsd: 2, effectiveFrom: "2026-12-10" }, {}, NOW);
    expect(res.recalculated).toBe(1);
    const get = (id: string) => prisma.aIUsageLog.findUniqueOrThrow({ where: { id } }).then((l) => l.estimatedCostUsd);
    expect(await get(early.id)).toBeNull();
    expect(Number(await get(late.id))).toBeCloseTo(0.002, 6);
    expect(Number(await get(cached.id))).toBe(0);
    expect(await get(foreign.id)).toBeNull();

    // Aynı gün için tekrar girilirse güncellenir (yeni satır açılmaz) ve yeniden hesaplanır.
    await setModelPrice(admin, { provider: "gemini", model: "test-model", inputPricePer1MUsd: 2, outputPricePer1MUsd: 4, effectiveFrom: "2026-12-10" }, {}, NOW);
    expect(await prisma.aIModelPrice.count({ where: { companyId: admin.companyId } })).toBe(1);
    expect(Number(await get(late.id))).toBeCloseTo(0.004, 6);

    const audit = await listAuditLogs(admin, { category: "ai" });
    expect(audit.items[0]).toMatchObject({ action: "ai.price-set", label: "AI model fiyatı tanımlandı" });
    expect(audit.items[0].detail).toContain("1 kaydın tahmini maliyeti yeniden hesaplandı");
  });

  it("sonraki bir şirket fiyatının aralığındaki kayıtlara dokunulmaz", async () => {
    await setModelPrice(admin, { provider: "gemini", model: "test-model", inputPricePer1MUsd: 5, outputPricePer1MUsd: 5, effectiveFrom: "2026-12-14" }, {}, NOW);
    const after14 = await log(emp, { createdAt: new Date("2026-12-15T09:00:00Z") });
    await setModelPrice(admin, { provider: "gemini", model: "test-model", inputPricePer1MUsd: 5, outputPricePer1MUsd: 5, effectiveFrom: "2026-12-14" }, {}, NOW);
    const before = Number((await prisma.aIUsageLog.findUniqueOrThrow({ where: { id: after14.id } })).estimatedCostUsd);
    await setModelPrice(admin, { provider: "gemini", model: "test-model", inputPricePer1MUsd: 1, outputPricePer1MUsd: 1, effectiveFrom: "2026-12-01" }, {}, NOW);
    expect(Number((await prisma.aIUsageLog.findUniqueOrThrow({ where: { id: after14.id } })).estimatedCostUsd)).toBe(before);
  });

  it("gelecek tarih reddedilir; fiyatı yalnızca ADMIN girer", async () => {
    const input = { provider: "gemini" as const, model: "test-model", inputPricePer1MUsd: 1, outputPricePer1MUsd: 1, effectiveFrom: "2026-12-17" };
    expect(await code(setModelPrice(admin, input, {}, NOW))).toBe("VALIDATION_ERROR");
    expect(await code(setModelPrice(manager, { ...input, effectiveFrom: "2026-12-16" }, {}, NOW))).toBe("FORBIDDEN");
    expect(await code(listModelPrices(emp, NOW))).toBe("FORBIDDEN");
  });

  it("fiyat listesi kullanılan modelleri, fiyatı ve kaynağını gösterir", async () => {
    await log(emp);
    let list = await listModelPrices(admin, NOW);
    expect(list.models.find((m) => m.model === "test-model")).toMatchObject({ price: null });
    await setModelPrice(admin, { provider: "gemini", model: "test-model", inputPricePer1MUsd: 1.5, outputPricePer1MUsd: 3, effectiveFrom: "2026-12-01" }, {}, NOW);
    list = await listModelPrices(admin, NOW);
    expect(list.models.find((m) => m.model === "test-model")?.price).toMatchObject({ input: 1.5, output: 3, source: "company" });
    expect(list.history).toHaveLength(1);
    expect((await listModelPrices(other, NOW)).history).toHaveLength(0);
  });
});

describe("Bütçe uyarıları", () => {
  const budgetNotes = () => prisma.notification.findMany({ where: { type: "AI_BUDGET_WARNING" }, orderBy: { createdAt: "asc" } });

  it("eşik aşılınca aktif yöneticilere ayda bir kez uyarı gider; çalışanlara gitmez", async () => {
    await log(emp, { estimatedCostUsd: 41 }); // 41 / 50 = %82
    expect(await checkBudgetAlerts(admin.companyId, NOW)).toBe("threshold");
    expect(await checkBudgetAlerts(admin.companyId, NOW)).toBeNull();
    const notes = await budgetNotes();
    expect(notes.map((n) => n.userId).sort()).toEqual([admin.userId, admin2.userId].sort());
    expect(notes[0]).toMatchObject({ companyId: admin.companyId, link: "/sirket/yapay-zeka", title: "Yapay zekâ bütçesi: %82 kullanıldı" });
  });

  it("bütçe dolunca ayrı bir uyarı gider ve istek engellenir", async () => {
    await log(emp, { estimatedCostUsd: 41 });
    await checkBudgetAlerts(admin.companyId, NOW);
    await log(emp, { estimatedCostUsd: 10 }); // 51 / 50
    setProviderForTests(okProvider());
    expect(await code(runAI(emp, { ...simple, now: NOW }))).toBe("AI_LIMIT_EXCEEDED");
    const notes = await budgetNotes();
    expect(notes.map((n) => n.title)).toContain("Yapay zekâ aylık bütçesi doldu");
    expect(notes).toHaveLength(4); // 2 yönetici × (eşik + doldu)
    expect(await checkBudgetAlerts(admin.companyId, NOW)).toBeNull();
  });

  it("doğrudan bütçe aşılırsa yalnızca 'doldu' uyarısı gider (çift bildirim yok)", async () => {
    await log(emp, { estimatedCostUsd: 60 });
    expect(await checkBudgetAlerts(admin.companyId, NOW)).toBe("limit");
    expect(await budgetNotes()).toHaveLength(2);
  });

  it("yeni ayda uyarı tekrar gönderilebilir", async () => {
    await log(emp, { estimatedCostUsd: 45 });
    await checkBudgetAlerts(admin.companyId, NOW);
    const nextMonth = new Date("2027-01-05T09:00:00Z");
    await log(emp, { estimatedCostUsd: 45, createdAt: nextMonth });
    expect(await checkBudgetAlerts(admin.companyId, nextMonth)).toBe("threshold");
  });

  it("bildirim tercihi kapalı yöneticiye gitmez", async () => {
    await updatePreferences(admin2.userId, { aiBudget: false });
    await log(emp, { estimatedCostUsd: 45 });
    await checkBudgetAlerts(admin.companyId, NOW);
    expect((await budgetNotes()).map((n) => n.userId)).toEqual([admin.userId]);
  });

  it("maliyetli başarılı istek sonrası eşik kontrol edilir", async () => {
    await prisma.aIModelPrice.create({ data: { provider: "gemini", model: "test-model", inputPricePer1MUsd: 30000, outputPricePer1MUsd: 20000, effectiveFrom: new Date("2026-01-01") } });
    setProviderForTests(okProvider()); // 1000×30000/1M + 500×20000/1M = 40 USD
    await runAI(emp, { ...simple, now: NOW });
    expect((await budgetNotes()).length).toBe(2);
  });
});

describe("Bütçe ve limit ayarları", () => {
  it("ADMIN günceller, değişiklik denetim kaydına yazılır; değişmeyen alan kaydedilmez", async () => {
    const res = await updateAiBudget(admin, { monthlyBudgetUsd: 120, perUserDailyRequests: 100, alertThresholdPercent: 90 }, {}, NOW);
    expect(res).toMatchObject({ monthlyBudgetUsd: 120, perUserDailyRequests: 100, alertThresholdPercent: 90 });
    const audit = await listAuditLogs(admin, { category: "ai" });
    expect(audit.total).toBe(1);
    expect(audit.items[0].detail).toBe("aylık bütçe: $50,00 → $120,00 · uyarı eşiği: %80 → %90");

    await updateAiBudget(admin, { monthlyBudgetUsd: 120 }, {}, NOW);
    expect((await listAuditLogs(admin, { category: "ai" })).total).toBe(1);
  });

  it("bütçe değişince bu ayın uyarıları yeni değere göre tekrar değerlendirilir", async () => {
    await log(emp, { estimatedCostUsd: 45 });
    await checkBudgetAlerts(admin.companyId, NOW);
    await updateAiBudget(admin, { monthlyBudgetUsd: 200 }, {}, NOW); // %22,5 → uyarı yok
    expect(await prisma.notification.count({ where: { type: "AI_BUDGET_WARNING" } })).toBe(2);
    await updateAiBudget(admin, { monthlyBudgetUsd: 40 }, {}, NOW); // doldu
    expect(await prisma.notification.count({ where: { type: "AI_BUDGET_WARNING", title: "Yapay zekâ aylık bütçesi doldu" } })).toBe(2);
  });

  it("AI kapatılınca istekler engellenir; ayarı yalnızca ADMIN değiştirir", async () => {
    await updateAiBudget(admin, { aiEnabled: false }, {}, NOW);
    setProviderForTests(okProvider());
    expect(await code(runAI(emp, { ...simple, now: NOW }))).toBe("AI_DISABLED");
    expect(await code(updateAiBudget(manager, { aiEnabled: true }, {}, NOW))).toBe("FORBIDDEN");
  });

  it("günlük limit yeni değerle uygulanır", async () => {
    await updateAiBudget(admin, { perUserDailyRequests: 1 }, {}, NOW);
    setProviderForTests(okProvider());
    await runAI(emp, { ...simple, now: NOW });
    expect(await code(runAI(emp, { ...simple, now: NOW }))).toBe("AI_LIMIT_EXCEEDED");
  });
});

describe("Kullanım raporu", () => {
  it("yalnızca ADMIN görür; önbellek ve engellenenler maliyete/isteğe sayılmaz; başka şirket hariç", async () => {
    await log(emp, { estimatedCostUsd: 1.5 });
    await log(manager, { estimatedCostUsd: 0.5, operation: "WORK_ANALYZE" });
    await log(emp, { status: "ERROR", errorCode: "timeout", attempts: 3, estimatedCostUsd: null, promptTokens: 0, completionTokens: 0, totalTokens: 0 });
    await log(emp, { cached: true, estimatedCostUsd: 0, promptTokens: 0, completionTokens: 0, totalTokens: 0 });
    await log(emp, { status: "BLOCKED", errorCode: "user_daily_limit", promptTokens: 0, completionTokens: 0, totalTokens: 0 });
    await log(emp, { estimatedCostUsd: null }); // fiyatsız
    await log(other, { estimatedCostUsd: 99 });

    expect(await code(aiUsageOverview(manager, null, NOW))).toBe("FORBIDDEN");
    expect(await code(aiUsageOverview(emp, null, NOW))).toBe("FORBIDDEN");

    const o = await aiUsageOverview(admin, null, NOW);
    expect(o.month).toBe("2026-12");
    expect(o.totals).toMatchObject({ requests: 4, success: 3, errors: 1, cachedHits: 1, blocked: 1, retried: 1, totalTokens: 4500 });
    expect(o.totals.costUsd).toBeCloseTo(2, 6);
    expect(o.budgetUsedPercent).toBeCloseTo(4, 6);
    expect(o.unpriced).toEqual([{ provider: "gemini", model: "test-model", requests: 1 }]);
    expect(o.byUser.map((u) => u.name)).toEqual(["Burak Çalışan", "Mert Yönetici"]);
    expect(o.byOperation.map((x) => x.operation).sort()).toEqual(["ASSISTANT_CHAT", "WORK_ANALYZE"]);
    expect(o.errorCodes).toEqual(
      expect.arrayContaining([
        { status: "ERROR", errorCode: "timeout", count: 1 },
        { status: "BLOCKED", errorCode: "user_daily_limit", count: 1 },
      ]),
    );
    expect(o.recentErrors[0]).toMatchObject({ userName: "Burak Çalışan" });
    expect(o.series).toHaveLength(16); // 1–16 Aralık
    expect(o.series.find((d) => d.key === "2026-12-16")).toMatchObject({ requests: 4 });
  });

  it("ay parametresi: son 6 ay dışındaki veya geçersiz ay mevcut aya düşer", async () => {
    await log(emp, { createdAt: new Date("2026-11-20T09:00:00Z"), estimatedCostUsd: 3 });
    const nov = await aiUsageOverview(admin, "2026-11", NOW);
    expect(nov).toMatchObject({ month: "2026-11", isCurrentMonth: false });
    expect(nov.totals.costUsd).toBe(3);
    expect(nov.series).toHaveLength(30);
    expect((await aiUsageOverview(admin, "2020-01", NOW)).month).toBe("2026-12");
    expect(nov.months).toEqual(["2026-12", "2026-11", "2026-10", "2026-09", "2026-08", "2026-07"]);
  });

  it("kişisel kullanım yalnızca kendi kayıtlarını ve limitleri gösterir", async () => {
    await log(emp, { operation: "WORK_ANALYZE" });
    await log(emp, { cached: true, promptTokens: 0, completionTokens: 0, totalTokens: 0 });
    await log(manager);
    const mine = await myAiUsage(emp, NOW);
    expect(mine.today).toEqual({ requests: 1, tokens: 1500, requestLimit: 100, tokenLimit: 200000 });
    expect(mine.month).toMatchObject({ requests: 1, tokens: 1500, cachedHits: 1 });
    expect(mine.month.byOperation).toEqual([{ operation: "WORK_ANALYZE", requests: 1, tokens: 1500 }]);
  });
});
