import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/db/prisma";
import { DEMO_AI_LIMITS, DEMO_COMPANY_SLUG, DEMO_USERS } from "@/lib/demo/accounts";
import { isDemoLockedCompany, isDemoLockedUser } from "@/lib/demo/guard";
import { seedDemo } from "@/prisma/seed-demo";
import { listAuditLogs } from "@/services/admin.service";
import { setModelPrice, updateAiBudget } from "@/services/ai/usage.service";
import { createCompany, createInvitation, setCompanyLogo, updateCompany, updateMember, type Actor } from "@/services/company.service";
import { resetDemo } from "@/services/demo.service";
import { revokeOtherSessions, revokeSession, setAvatar, updateProfile } from "@/services/user.service";
import { actorFor, createSession, createUser, resetDatabase } from "../support/db";

/** Aşama 8 — herkese açık demo: korumalar, gece sıfırlaması, kayıt ve kullanılmayan auth uçları. */

const NOW = new Date("2026-12-16T09:00:00Z");
const PNG = "data:image/png;base64,iVBORw0KGgo=";

async function expectDemoRestricted(p: Promise<unknown>) {
  await expect(p).rejects.toMatchObject({ code: "DEMO_RESTRICTED", status: 403 });
}

function setDemoMode(on: boolean) {
  if (on) process.env.DEMO_MODE = "true";
  else delete process.env.DEMO_MODE;
}

afterEach(() => setDemoMode(false));

describe("Demo korumaları", () => {
  let demoAdmin: Actor;
  let realAdmin: Actor;

  beforeEach(async () => {
    await resetDatabase();
    const { companyId } = await seedDemo(prisma, { now: NOW });
    const selin = await prisma.user.findUniqueOrThrow({ where: { email: "selin@nova.test" } });
    demoAdmin = await actorFor(selin.id, companyId);
    const real = await createUser("Gerçek Admin");
    realAdmin = await actorFor(real.id, (await createCompany(real.id, { name: "Gerçek Şirket" })).id);
  });

  it("DEMO_MODE kapalıyken (yerel geliştirme) demo hesapları serbesttir", async () => {
    await updateProfile(demoAdmin.userId, { name: "Selin Yeni" });
    await updateCompany(demoAdmin, { name: "Nova Yeni" });
    expect(await isDemoLockedUser(demoAdmin.userId)).toBe(false);
    expect(await isDemoLockedCompany(demoAdmin.companyId)).toBe(false);
  });

  it("DEMO_MODE açıkken demo hesabının profil, parola dışı hesap ve oturum işlemleri engellenir", async () => {
    setDemoMode(true);
    const s1 = await createSession(demoAdmin.userId);
    const s2 = await createSession(demoAdmin.userId);
    await expectDemoRestricted(updateProfile(demoAdmin.userId, { name: "Kötü Ad" }));
    await expectDemoRestricted(setAvatar(demoAdmin.userId, PNG));
    await expectDemoRestricted(revokeOtherSessions(demoAdmin.userId, s1.id));
    await expectDemoRestricted(revokeSession(demoAdmin.userId, s1.id, s2.id));
    await expectDemoRestricted(createCompany(demoAdmin.userId, { name: "Yeni Şirket" }));
    // Hiçbir şey değişmedi.
    expect(await prisma.user.findUniqueOrThrow({ where: { id: demoAdmin.userId }, select: { name: true, image: true } })).toEqual({ name: "Selin Arslan", image: null });
    expect(await prisma.session.count({ where: { userId: demoAdmin.userId } })).toBe(2);
    expect(await isDemoLockedUser(demoAdmin.userId)).toBe(true);
  });

  it("DEMO_MODE açıkken demo şirketinin ad, logo, rol ve AI ayarları engellenir", async () => {
    setDemoMode(true);
    const burak = await prisma.companyMember.findFirstOrThrow({ where: { companyId: demoAdmin.companyId, user: { email: "burak@nova.test" } } });
    await expectDemoRestricted(updateCompany(demoAdmin, { name: "Ele geçirildi" }));
    await expectDemoRestricted(setCompanyLogo(demoAdmin, PNG));
    await expectDemoRestricted(updateMember(demoAdmin, burak.id, { role: "ADMIN" }));
    await expectDemoRestricted(updateMember(demoAdmin, burak.id, { status: "DISABLED" }));
    await expectDemoRestricted(createInvitation(demoAdmin, { email: "gercek.kisi@example.com", role: "EMPLOYEE" }));
    await expectDemoRestricted(updateAiBudget(demoAdmin, { perUserDailyRequests: 100_000 }, {}, NOW));
    await expectDemoRestricted(
      setModelPrice(demoAdmin, { provider: "gemini", model: "gemini-3.5-flash", inputPricePer1MUsd: 0, outputPricePer1MUsd: 0, effectiveFrom: "2026-12-01" }, {}, NOW),
    );
    expect((await prisma.companyMember.findUniqueOrThrow({ where: { id: burak.id } })).role).toBe("EMPLOYEE");
    expect(await isDemoLockedCompany(demoAdmin.companyId)).toBe(true);
  });

  it("DEMO_MODE açıkken bile gerçek (demo olmayan) kullanıcı ve şirketler etkilenmez", async () => {
    setDemoMode(true);
    await updateProfile(realAdmin.userId, { name: "Gerçek Ad" });
    await setAvatar(realAdmin.userId, PNG);
    await updateCompany(realAdmin, { name: "Gerçek Şirket 2" });
    await updateAiBudget(realAdmin, { perUserDailyRequests: 50 }, {}, NOW);
    await createInvitation(realAdmin, { email: "yeni.calisan@example.com", role: "EMPLOYEE" });
    expect(await isDemoLockedUser(realAdmin.userId)).toBe(false);
    expect(await isDemoLockedCompany(realAdmin.companyId)).toBe(false);
  });
});

describe("Demo sıfırlaması", () => {
  beforeEach(resetDatabase);

  it("yalnızca DEMO_MODE açıkken çalışır", async () => {
    await expect(resetDemo(NOW)).rejects.toMatchObject({ code: "NOT_CONFIGURED", status: 503 });
    expect(await prisma.company.count()).toBe(0);
  });

  it("demo şirketini baştan kurar: kullanıcılar ve oturumlar korunur, ziyaretçi değişiklikleri silinir, gerçek şirketler kalır", async () => {
    setDemoMode(true);
    const first = await resetDemo(NOW);
    expect(first).toMatchObject({ projects: 4, tasks: 23, workLogs: 15, meetings: 6 });
    const users = await prisma.user.findMany({ where: { isDemo: true }, select: { id: true, email: true }, orderBy: { email: "asc" } });
    expect(users.map((u) => u.email).sort()).toEqual(DEMO_USERS.map((u) => u.email).sort());

    // Ziyaretçi değişiklikleri (DEMO_MODE kapalıyken yapılmış gibi doğrudan veritabanına):
    const burak = users.find((u) => u.email === "burak@nova.test")!;
    await prisma.user.update({ where: { id: burak.id }, data: { name: "Değişmiş", image: PNG } });
    await prisma.task.create({ data: { companyId: first.companyId, title: "Ziyaretçinin görevi" } });
    const session = await createSession(burak.id, first.companyId);
    const real = await createUser("Gerçek");
    const realCompany = await createCompany(real.id, { name: "Gerçek Şirket" });

    const second = await resetDemo(new Date(NOW.getTime() + 86_400_000));
    expect(second.companyId).not.toBe(first.companyId);
    expect(await prisma.company.count({ where: { slug: DEMO_COMPANY_SLUG } })).toBe(1);
    expect(await prisma.task.count({ where: { title: "Ziyaretçinin görevi" } })).toBe(0);
    expect(await prisma.user.findUniqueOrThrow({ where: { id: burak.id }, select: { name: true, image: true } })).toEqual({ name: "Burak Demir", image: null });
    // Aynı kullanıcı kimlikleri: açık oturum geçerli kalır ve yeni şirketteki üyeliğe çözülür.
    expect((await prisma.user.findMany({ where: { isDemo: true }, select: { id: true } })).map((u) => u.id).sort()).toEqual(users.map((u) => u.id).sort());
    expect(await prisma.session.findUnique({ where: { id: session.id } })).not.toBeNull();
    expect(await prisma.companyMember.count({ where: { userId: burak.id, companyId: second.companyId } })).toBe(1);
    // Gerçek şirket ve kullanıcısı yerinde.
    expect(await prisma.company.findUnique({ where: { id: realCompany.id } })).not.toBeNull();
    expect((await prisma.user.findUniqueOrThrow({ where: { id: real.id } })).isDemo).toBe(false);
  });

  it("herkese açık demoda demo şirketine sıkı AI limitleri uygulanır; tarihler sıfırlama gününe göre hesaplanır", async () => {
    setDemoMode(true);
    const { companyId } = await resetDemo(NOW);
    const budget = await prisma.aIUsageBudget.findUniqueOrThrow({ where: { companyId } });
    expect({ ...budget, monthlyBudgetUsd: Number(budget.monthlyBudgetUsd) }).toMatchObject(DEMO_AI_LIMITS);

    // Bir hafta sonra sıfırlanınca görev tarihleri de bir hafta ilerler (modül yüklendiği güne sabit kalmaz).
    const due = async () => (await prisma.task.findMany({ where: { company: { slug: DEMO_COMPANY_SLUG }, dueDate: { not: null } }, select: { dueDate: true }, orderBy: { dueDate: "asc" }, take: 1 }))[0].dueDate!;
    const before = await due();
    await resetDemo(new Date(NOW.getTime() + 7 * 86_400_000));
    expect((await due()).getTime() - before.getTime()).toBe(7 * 86_400_000);
  });

  it("denetim kaydı örnek yönetim geçmişiyle gelir; sıfırlamalar sahipsiz kayıt bırakmaz, gerçek şirketin kaydı kalır", async () => {
    setDemoMode(true);
    const real = await createUser("Gerçek");
    const realCompany = await createCompany(real.id, { name: "Gerçek Şirket" });
    const first = await resetDemo(NOW);
    const selin = await prisma.user.findUniqueOrThrow({ where: { email: "selin@nova.test" } });
    const admin = await actorFor(selin.id, first.companyId);
    const { items, total } = await listAuditLogs(admin, {});
    expect(total).toBe(15);
    expect(items[0]).toMatchObject({ action: "company.update", label: "Şirket bilgileri güncellendi" });
    expect(items.map((i) => i.action)).toEqual(expect.arrayContaining(["company.create", "invitation.create", "invitation.accept", "team.lead-set", "member.job-title", "ai.budget-update"]));
    expect(items.find((i) => i.action === "member.job-title")?.detail).toBe("Zeynep Çelik: UI/UX Tasarımcısı");
    expect(items.every((i) => i.createdAt.getTime() <= NOW.getTime())).toBe(true);

    await resetDemo(new Date(NOW.getTime() + 86_400_000));
    await resetDemo(new Date(NOW.getTime() + 2 * 86_400_000));
    expect(await prisma.auditLog.count({ where: { companyId: null } })).toBe(0);
    expect(await prisma.auditLog.count({ where: { company: { slug: DEMO_COMPANY_SLUG } } })).toBe(16); // 15 + listede gösterilmeyen demo.seed
    expect(await prisma.auditLog.count({ where: { companyId: realCompany.id } })).toBe(1);
  });

  it("örnek toplantı, teslim ve iş kayıtları hafta sonuna düşmez (bugün hariç)", async () => {
    const weekday = (d: Date) => new Date(d.getTime() + 3 * 3_600_000).getUTCDay(); // İstanbul (UTC+3)
    const dateWeekday = (d: Date) => d.getUTCDay(); // DATE sütunları
    for (const now of [new Date("2026-12-18T09:00:00Z"), new Date("2026-12-19T09:00:00Z")]) {
      const { companyId } = await seedDemo(prisma, { now });
      const todayDow = weekday(now);
      const meetings = await prisma.meeting.findMany({ where: { companyId }, select: { startsAt: true } });
      const tasks = await prisma.task.findMany({ where: { companyId, dueDate: { not: null } }, select: { dueDate: true } });
      const logs = await prisma.workLog.findMany({ where: { companyId }, select: { workDate: true } });
      const sameDay = (d: Date) => d.toISOString().slice(0, 10) === new Date(now.getTime() + 3 * 3_600_000).toISOString().slice(0, 10);
      expect(meetings.length).toBeGreaterThan(0);
      for (const m of meetings) expect([0, 6]).not.toContain(weekday(m.startsAt));
      for (const t of tasks) if (!sameDay(t.dueDate!)) expect([0, 6], `teslim ${t.dueDate!.toISOString()} (bugün ${todayDow})`).not.toContain(dateWeekday(t.dueDate!));
      for (const l of logs) if (!sameDay(l.workDate)) expect([0, 6]).not.toContain(dateWeekday(l.workDate));
    }
  });

  it("yerel seed varsayılan AI limitlerini kullanır", async () => {
    const { companyId } = await seedDemo(prisma, { now: NOW });
    expect((await prisma.aIUsageBudget.findUniqueOrThrow({ where: { companyId } })).perUserDailyRequests).toBe(100);
  });
});

describe("Kimlik doğrulama yüzeyi", () => {
  afterEach(() => vi.resetModules());

  it("uygulamanın kullanmadığı Better Auth uçları HTTP'den kapalıdır (404)", async () => {
    const { auth } = await import("@/lib/auth/auth");
    for (const path of ["update-user", "change-password", "revoke-other-sessions", "change-email", "delete-user"]) {
      const res = await auth.handler(new Request(`http://localhost:3000/api/auth/${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }));
      expect(res.status, path).toBe(404);
    }
  });

  it("DEMO_MODE açıkken yeni kayıt kapalıdır; kapalıyken açıktır", async () => {
    await resetDatabase();
    setDemoMode(true);
    vi.resetModules();
    const demoAuth = (await import("@/lib/auth/auth")).auth;
    await expect(demoAuth.api.signUpEmail({ body: { name: "Ziyaretçi", email: "ziyaretci@test.local", password: "Parola123!" } })).rejects.toBeTruthy();
    expect(await prisma.user.count({ where: { email: "ziyaretci@test.local" } })).toBe(0);

    setDemoMode(false);
    vi.resetModules();
    const normalAuth = (await import("@/lib/auth/auth")).auth;
    await normalAuth.api.signUpEmail({ body: { name: "Yeni", email: "yeni@test.local", password: "Parola123!" } });
    const created = await prisma.user.findUniqueOrThrow({ where: { email: "yeni@test.local" } });
    expect(created.isDemo).toBe(false);
  });
});
