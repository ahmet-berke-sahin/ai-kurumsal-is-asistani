import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db/prisma";
import { meetingSchema, noteSchema, projectSchema, taskSchema, workLogSchema } from "@/lib/validations/work";
import { runAI, setRetryOptionsForTests } from "@/services/ai/ai.service";
import { retrieveContext } from "@/services/ai/context";
import { setProviderForTests } from "@/services/ai/provider";
import { MockProvider } from "@/services/ai/providers/mock";
import { generateNarrative } from "@/services/ai/report-generator";
import { ProviderError, type AIProvider, type GenerateRequest, type GenerateResult } from "@/services/ai/types";
import { analyzeWork } from "@/services/ai/work-analyzer";
import { getConversation, sendMessage } from "@/services/ai/work-assistant";
import { createCompany, type Actor } from "@/services/company.service";
import { createMeeting } from "@/services/meeting.service";
import { createNote } from "@/services/note.service";
import { createProject } from "@/services/project.service";
import { createReport, getReport } from "@/services/report.service";
import { createTask } from "@/services/task.service";
import { createWorkLog } from "@/services/worklog.service";
import { z } from "zod";
import { actorFor, addMember, createUser, resetDatabase } from "../support/db";

/**
 * Aşama 4 — AI katmanı. Gerçek sağlayıcıya istek atılmaz: demo sağlayıcı ve
 * test içinde tanımlanan sahte sağlayıcılar kullanılır.
 */

class FakeProvider implements AIProvider {
  readonly name = "fake";
  readonly model = "m1";
  calls = 0;
  lastRequest: GenerateRequest | null = null;
  constructor(private impl: (req: GenerateRequest, call: number) => Promise<GenerateResult>) {}
  async generate(req: GenerateRequest) {
    this.calls++;
    this.lastRequest = req;
    return this.impl(req, this.calls);
  }
}

const usage = { promptTokens: 1000, completionTokens: 500, totalTokens: 1500 };
const json = (v: unknown) => async () => ({ text: JSON.stringify(v), usage });
const NOW = new Date("2026-12-16T09:00:00Z"); // İstanbul 12:00, Çarşamba
const simple = { operation: "DAILY_INSIGHT" as const, system: "test", messages: [{ role: "user" as const, content: "x" }], schema: z.object({ ok: z.boolean() }) };

describe("AI katmanı", () => {
  let emp: Actor;
  let emp2: Actor;
  let manager: Actor;

  beforeAll(() => setRetryOptionsForTests({ sleep: async () => {} }));
  afterEach(() => setProviderForTests(undefined));

  beforeEach(async () => {
    await resetDatabase();
    const [a, m, e, e2] = await Promise.all([createUser("Admin"), createUser("Mert Yönetici"), createUser("Burak Çalışan"), createUser("Zeynep Çalışan")]);
    const company = await createCompany(a.id, { name: "Alfa" });
    await actorFor(a.id, company.id);
    manager = await addMember(m.id, company.id, "MANAGER");
    emp = await addMember(e.id, company.id, "EMPLOYEE");
    emp2 = await addMember(e2.id, company.id, "EMPLOYEE");
  });

  describe("runAI: yetki, limit ve bütçe", () => {
    it("sağlayıcı yapılandırılmamışsa AI_NOT_CONFIGURED döner", async () => {
      setProviderForTests(null);
      await expect(runAI(emp, simple)).rejects.toMatchObject({ code: "AI_NOT_CONFIGURED" });
    });

    it("şirket AI'yı kapattıysa istek engellenir ve BLOCKED olarak kaydedilir", async () => {
      const p = new FakeProvider(json({ ok: true }));
      setProviderForTests(p);
      await prisma.aIUsageBudget.update({ where: { companyId: emp.companyId }, data: { aiEnabled: false } });
      await expect(runAI(emp, simple)).rejects.toMatchObject({ code: "AI_DISABLED" });
      expect(p.calls).toBe(0);
      expect(await prisma.aIUsageLog.count({ where: { status: "BLOCKED", errorCode: "disabled" } })).toBe(1);
    });

    it("kullanıcının günlük istek limiti aşılınca sağlayıcı çağrılmaz", async () => {
      const p = new FakeProvider(json({ ok: true }));
      setProviderForTests(p);
      await prisma.aIUsageBudget.update({ where: { companyId: emp.companyId }, data: { perUserDailyRequests: 2 } });
      await runAI(emp, { ...simple, now: NOW });
      await runAI(emp, { ...simple, now: NOW });
      await expect(runAI(emp, { ...simple, now: NOW })).rejects.toMatchObject({ code: "AI_LIMIT_EXCEEDED" });
      expect(p.calls).toBe(2);
      // Limit kişiseldir: başka çalışan etkilenmez.
      await expect(runAI(emp2, { ...simple, now: NOW })).resolves.toBeTruthy();
    });

    it("aylık bütçe dolunca istekler engellenir", async () => {
      setProviderForTests(new FakeProvider(json({ ok: true })));
      await prisma.aIUsageLog.create({
        data: { companyId: emp.companyId, userId: emp2.userId, provider: "fake", model: "m1", operation: "ASSISTANT_CHAT", status: "SUCCESS", estimatedCostUsd: 60, createdAt: NOW },
      });
      await expect(runAI(emp, { ...simple, now: NOW })).rejects.toMatchObject({ code: "AI_LIMIT_EXCEEDED" });
    });

    it("tahmini maliyet tablodaki fiyattan, gerçek token sayılarıyla hesaplanır", async () => {
      setProviderForTests(new FakeProvider(json({ ok: true })));
      await prisma.aIModelPrice.create({ data: { provider: "fake", model: "m1", inputPricePer1MUsd: 1, outputPricePer1MUsd: 2, effectiveFrom: new Date("2026-01-01") } });
      const res = await runAI(emp, { ...simple, now: NOW });
      const log = await prisma.aIUsageLog.findUniqueOrThrow({ where: { id: res.usageLogId } });
      expect(log).toMatchObject({ status: "SUCCESS", promptTokens: 1000, completionTokens: 500, totalTokens: 1500 });
      expect(Number(log.estimatedCostUsd)).toBeCloseTo(0.002, 6); // 1000×1/1M + 500×2/1M
    });

    it("fiyat tanımlı değilse maliyet uydurulmaz (null)", async () => {
      setProviderForTests(new FakeProvider(json({ ok: true })));
      const res = await runAI(emp, simple);
      expect((await prisma.aIUsageLog.findUniqueOrThrow({ where: { id: res.usageLogId } })).estimatedCostUsd).toBeNull();
    });
  });

  describe("runAI: hata yönetimi", () => {
    it("429 hatasında yeniden dener ve başarır", async () => {
      const p = new FakeProvider(async (_r, call) => {
        if (call < 3) throw new ProviderError("rate_limit", 429);
        return { text: '{"ok":true}', usage };
      });
      setProviderForTests(p);
      await expect(runAI(emp, simple)).resolves.toMatchObject({ data: { ok: true } });
      expect(p.calls).toBe(3);
    });

    it("kota hatasında tekrar denemez; anlaşılır hata döner ve kaydedilir", async () => {
      const p = new FakeProvider(async () => {
        throw new ProviderError("quota", 429);
      });
      setProviderForTests(p);
      await expect(runAI(emp, simple)).rejects.toMatchObject({ code: "AI_UNAVAILABLE", message: expect.stringContaining("kota") });
      expect(p.calls).toBe(1);
      expect(await prisma.aIUsageLog.count({ where: { status: "ERROR", errorCode: "quota" } })).toBe(1);
    });

    it("geçici hata sürerse en fazla 3 kez dener", async () => {
      const p = new FakeProvider(async () => {
        throw new ProviderError("unavailable", 503);
      });
      setProviderForTests(p);
      await expect(runAI(emp, simple)).rejects.toMatchObject({ code: "AI_UNAVAILABLE" });
      expect(p.calls).toBe(3);
    });

    it("geçersiz JSON veritabanına yazılmaz; harcanan token yine kayda geçer", async () => {
      setProviderForTests(new FakeProvider(async () => ({ text: "bu json değil", usage })));
      await expect(runAI(emp, simple)).rejects.toMatchObject({ code: "AI_INVALID_OUTPUT" });
      const log = await prisma.aIUsageLog.findFirstOrThrow({ where: { errorCode: "invalid_output" } });
      expect(log.totalTokens).toBe(1500);
    });
  });

  describe("İş analizi", () => {
    it("aynı metin tekrar analiz edilmez (önbellek)", async () => {
      const p = new FakeProvider(json({ title: "Gün", completedItems: ["Tasarım tamamlandı"], suggestedTasks: [] }));
      setProviderForTests(p);
      const text = "Bugün mobil uygulamanın tasarımını tamamladım ve testleri yaptım.";
      const first = await analyzeWork(emp, { text, workDate: "2026-12-16" }, NOW);
      const second = await analyzeWork(emp, { text, workDate: "2026-12-16" }, NOW);
      expect(first.meta.cached).toBe(false);
      expect(second.meta.cached).toBe(true);
      expect(p.calls).toBe(1);
      expect(second.analysis.completedItems).toEqual(["Tasarım tamamlandı"]);
    });

    it("proje kimliği modelden alınmaz: yalnızca kullanıcının görebildiği projeyle eşleşir", async () => {
      const visible = await createProject(manager, projectSchema.parse({ name: "Mobil Uygulama", status: "ACTIVE" }));
      await prisma.projectMember.create({ data: { projectId: visible.id, userId: emp.userId } });
      await createProject(manager, projectSchema.parse({ name: "Gizli Proje", status: "ACTIVE" }));

      setProviderForTests(new FakeProvider(json({ title: "x", projectName: "Gizli Proje" })));
      const hidden = await analyzeWork(emp, { text: "Gizli Proje için çalışmalar yaptım, testleri bitirdim." }, NOW);
      expect(hidden.analysis.projectId).toBeNull();

      setProviderForTests(new FakeProvider(json({ title: "x", projectName: "mobil uygulama" })));
      const ok = await analyzeWork(emp, { text: "Mobil uygulama ekranlarını tamamladım bugün." }, NOW);
      expect(ok.analysis.projectId).toBe(visible.id);
    });

    it("model çıktısı kırpılır ve geçersiz öğeler atılır", async () => {
      setProviderForTests(
        new FakeProvider(json({ title: "  Başlık  ", priority: "high", completedItems: ["a", 5, "", "b"], suggestedTasks: [{ title: "Sunum hazırla", dueDate: "yarın" }, { foo: 1 }] })),
      );
      const r = await analyzeWork(emp, { text: "Bugün sunum için hazırlık yaptım, yarın bitireceğim." }, NOW);
      expect(r.analysis.title).toBe("Başlık");
      expect(r.analysis.priority).toBe("HIGH");
      expect(r.analysis.completedItems).toEqual(["a", "b"]);
      expect(r.analysis.suggestedTasks).toEqual([{ title: "Sunum hazırla", priority: null, dueDate: null }]);
    });

    it("demo sağlayıcı örnek metinden tamamlanan, bekleyen ve görev önerisi çıkarır", async () => {
      setProviderForTests(new MockProvider());
      const r = await analyzeWork(
        emp,
        {
          text: "Bugün ABC şirketiyle müşteri toplantısı gerçekleştirdim. Mobil uygulamanın tasarımını tamamladım. Yazılım ekibinden API bağlantısı için dönüş bekliyorum. Yarın müşteri sunumunu hazırlamam gerekiyor.",
          workDate: "2026-12-16",
        },
        NOW,
      );
      expect(r.meta.demo).toBe(true);
      expect(r.analysis.completedItems.length).toBeGreaterThanOrEqual(1);
      expect(r.analysis.pendingItems).toHaveLength(1);
      expect(r.analysis.suggestedTasks[0]).toMatchObject({ dueDate: "2026-12-17" });
    });

    it("yalnızca onaylanan görevler iş kaydıyla birlikte oluşturulur", async () => {
      const analysis = (await (async () => {
        setProviderForTests(new FakeProvider(json({ title: "Gün", suggestedTasks: [{ title: "A" }, { title: "B" }] })));
        return analyzeWork(emp, { text: "Bugün çalıştım; A ve B işlerini yapmam gerekiyor." }, NOW);
      })()).analysis;
      const log = await createWorkLog(
        emp,
        workLogSchema.parse({
          title: "Gün",
          content: "Bugün çalıştım.",
          workDate: "2026-12-16",
          ai: { analysis, provider: "fake", model: "m1", tasks: [{ title: "Sunumu hazırla", priority: "HIGH", dueDate: "2026-12-17" }] },
        }),
      );
      const tasks = await prisma.task.findMany({ where: { workLogId: log.id } });
      expect(tasks).toHaveLength(1);
      expect(tasks[0]).toMatchObject({ title: "Sunumu hazırla", source: "AI", assigneeId: emp.userId, priority: "HIGH" });
      const stored = await prisma.workLog.findUniqueOrThrow({ where: { id: log.id } });
      expect(stored.aiAnalysis).toMatchObject({ provider: "fake", approvedTasks: ["Sunumu hazırla"] });
    });
  });

  describe("Asistan", () => {
    it("bağlama başkasının iş kayıtları, özel notları ve katılmadığı toplantılar girmez", async () => {
      await createWorkLog(emp, workLogSchema.parse({ title: "Benim kaydım", content: "Rapor modülü üzerinde çalıştım.", workDate: "2026-12-15" }));
      await createWorkLog(emp2, workLogSchema.parse({ title: "Zeynep kaydı", content: "Rapor tasarımı yaptım.", workDate: "2026-12-15" }));
      await createNote(emp2, noteSchema.parse({ title: "Rapor gizli not", content: "Rapor ile ilgili özel düşünceler" }));
      await createNote(emp2, noteSchema.parse({ title: "Rapor şirket notu", content: "Rapor herkese açık", visibility: "COMPANY" }));
      await createMeeting(manager, meetingSchema.parse({ title: "Rapor toplantısı", startsAt: "2026-12-15T10:00", participantIds: [emp2.userId] }));

      const ctx = await retrieveContext(emp, "Bu hafta rapor ile ilgili neler yaptım? Notlar ve toplantılar?", NOW);
      const titles = ctx.records.map((r) => r.title);
      expect(ctx.range?.label).toBe("Bu hafta");
      expect(titles).toContain("Benim kaydım");
      expect(titles).toContain("Rapor şirket notu");
      expect(titles).not.toContain("Zeynep kaydı");
      expect(titles).not.toContain("Rapor gizli not");
      expect(titles).not.toContain("Rapor toplantısı");
    });

    it("sohbet kaydedilir; uydurma kaynak referansları atılır; sohbet yalnızca sahibine açıktır", async () => {
      await createTask(emp, taskSchema.parse({ title: "Ödeme ekranını bitir" }));
      setProviderForTests(new FakeProvider(json({ answer: "Açık göreviniz: Ödeme ekranı [K1] ve [K99].", sources: ["K1", "K99"] })));
      const res = await sendMessage(emp, { message: "Yarın hangi işleri yapmam gerekiyor?" }, NOW);
      const conv = await getConversation(emp, res.conversationId);
      expect(conv.messages.map((m) => m.role)).toEqual(["USER", "ASSISTANT"]);
      const sources = conv.messages[1].sources as { ref: string; type: string; href: string }[];
      expect(sources.map((s) => s.ref)).toEqual(["K1"]);
      expect(sources[0]).toMatchObject({ type: "Task", href: expect.stringContaining("/gorevler?gorev=") });
      await expect(getConversation(emp2, res.conversationId)).rejects.toMatchObject({ code: "NOT_FOUND" });
    });

    it("gruplu referanslar ([K1, K99]) düzeltilir; modele durumlar Türkçe gider", async () => {
      await createTask(emp, taskSchema.parse({ title: "Ödeme ekranını bitir", priority: "HIGH" }));
      const fake = new FakeProvider(json({ answer: "Açık göreviniz var [K1, K99]. Uydurma [K42] silinir.", sources: [] }));
      setProviderForTests(fake);
      const res = await sendMessage(emp, { message: "Açık görevlerim neler?" }, NOW);
      const conv = await getConversation(emp, res.conversationId);
      expect(conv.messages[1].content).toBe("Açık göreviniz var [K1]. Uydurma silinir.");
      expect((conv.messages[1].sources as { ref: string }[]).map((s) => s.ref)).toEqual(["K1"]);

      const payload = fake.lastRequest!.messages.at(-1)!.content;
      expect(payload).toContain('"durum":"Yapılacak"');
      expect(payload).toContain('"oncelik":"Yüksek"');
      expect(payload).toContain('"tur":"Görev"');
      expect(payload).not.toMatch(/"(TODO|HIGH|Task)"/);
    });

    it("AI hata verirse mesaj kaydedilmez", async () => {
      setProviderForTests(new FakeProvider(async () => { throw new ProviderError("auth", 401); }));
      await expect(sendMessage(emp, { message: "Merhaba asistan" }, NOW)).rejects.toMatchObject({ code: "AI_UNAVAILABLE" });
      expect(await prisma.aIConversation.count()).toBe(0);
    });
  });

  describe("Raporlar", () => {
    it("rapor gerçek verilerden hesaplanır; AI yorumu ayrı saklanır; rapor yalnızca sahibine açıktır", async () => {
      const t = await createTask(emp, taskSchema.parse({ title: "Tamamlanan iş" }));
      await prisma.task.update({ where: { id: t.id }, data: { status: "DONE", completedAt: new Date("2026-12-15T10:00:00Z") } });
      await createTask(emp, taskSchema.parse({ title: "Açık iş", dueDate: "2026-12-10" }));
      await createWorkLog(emp, workLogSchema.parse({ title: "Kayıt", content: "Çalıştım.", workDate: "2026-12-15", completedItems: ["x", "y"] }));

      const { id } = await createReport(emp, { type: "WEEKLY", from: "2026-12-14", to: "2026-12-16" }, NOW);
      const report = await getReport(emp, id);
      expect(report.data.totals).toMatchObject({ completedTasks: 1, openTasks: 1, overdueTasks: 1, workLogs: 1, completedItems: 2 });
      expect(report.data.series).toHaveLength(3);
      expect(report.aiNarrative).toBeNull();

      setProviderForTests(new FakeProvider(json({ summary: "Verimli bir hafta.", highlights: ["1 görev tamamlandı"], risks: [], nextSteps: [] })));
      const n = await generateNarrative(emp, id, NOW);
      expect(n.aiNarrative).toContain("### Öne çıkanlar");
      expect((await getReport(emp, id)).data.totals.completedTasks).toBe(1); // gerçek veri değişmez

      await expect(getReport(emp2, id)).rejects.toMatchObject({ code: "NOT_FOUND" });
      await expect(generateNarrative(emp2, id, NOW)).rejects.toMatchObject({ code: "NOT_FOUND" });
    });

    it("görünmeyen proje için proje raporu oluşturulamaz", async () => {
      const p = await createProject(manager, projectSchema.parse({ name: "Yönetici projesi", status: "ACTIVE" }));
      await expect(createReport(emp, { type: "PROJECT", from: "2026-12-01", to: "2026-12-16", projectId: p.id }, NOW)).rejects.toMatchObject({ code: "NOT_FOUND" });
    });
  });
});
