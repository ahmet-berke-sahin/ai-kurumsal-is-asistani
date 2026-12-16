import { beforeEach, describe, expect, it } from "vitest";
import { authorizeCron } from "@/lib/api/cron-auth";
import { prisma } from "@/lib/db/prisma";
import { endOfDayFromInput } from "@/lib/utils/dates";
import { createCompany, updateMember, type Actor } from "@/services/company.service";
import { updatePreferences } from "@/services/notification.service";
import { ensureUserReminders, resetReminderThrottleForTests, runReminders } from "@/services/reminder.service";
import { actorFor, addMember, createUser, resetDatabase } from "../support/db";

/** Aşama 7 — zamanlanmış hatırlatmalar: görev yaklaşıyor/gecikti, toplantı, tekrar yok, tercihler, kapsam. */

const NOW = new Date("2026-12-16T09:00:00Z"); // İstanbul 16 Aralık 12:00

let admin: Actor;
let emp: Actor;
let emp2: Actor;
let other: Actor;

function task(assignee: Actor | null, due: string | null, extra: Record<string, unknown> = {}) {
  return prisma.task.create({
    data: {
      companyId: (assignee ?? admin).companyId,
      title: `Görev ${due ?? "tarihsiz"}`,
      assigneeId: assignee?.userId ?? null,
      dueDate: due ? endOfDayFromInput(due) : null,
      ...extra,
    },
  });
}

const notes = (type?: string) =>
  prisma.notification.findMany({ where: type ? { type: type as never } : {}, orderBy: { createdAt: "asc" }, select: { userId: true, type: true, title: true, body: true, link: true, dedupeKey: true } });

beforeEach(async () => {
  await resetDatabase();
  resetReminderThrottleForTests();
  const a = await createUser("Selin Admin");
  const company = await createCompany(a.id, { name: "Nova" });
  admin = await actorFor(a.id, company.id);
  emp = await addMember((await createUser("Burak Çalışan")).id, company.id, "EMPLOYEE");
  emp2 = await addMember((await createUser("Zeynep Çalışan")).id, company.id, "EMPLOYEE");
  const o = await createUser("Diğer Admin");
  other = await actorFor(o.id, (await createCompany(o.id, { name: "Rakip" })).id);
});

describe("Görev hatırlatmaları", () => {
  it("teslimi bugün veya yarın olana 'yaklaşıyor', geçmiş olana 'gecikti' gider; ikinci çalıştırmada tekrar gitmez", async () => {
    const today = await task(emp, "2026-12-16");
    const tomorrow = await task(emp, "2026-12-17");
    await task(emp, "2026-12-19"); // 3 gün sonra: henüz değil
    const late = await task(emp, "2026-12-14");
    await task(emp, "2026-12-15", { status: "DONE" }); // tamamlanmış
    await task(null, "2026-12-15"); // atanmamış
    await task(emp, "2026-12-15", { deletedAt: NOW }); // silinmiş

    expect(await runReminders(NOW)).toEqual({ dueSoon: 2, overdue: 1, meetings: 0 });
    const due = await notes("TASK_DUE_SOON");
    expect(due.map((n) => n.body).sort()).toEqual([`"${today.title}" görevinin son günü bugün.`, `"${tomorrow.title}" görevinin son günü yarın.`].sort());
    expect(due[0]).toMatchObject({ userId: emp.userId, title: "Teslim tarihi yaklaşıyor" });
    expect(await notes("TASK_OVERDUE")).toEqual([
      expect.objectContaining({ body: `"${late.title}" görevinin teslim tarihi (14 Aralık) geçti.`, link: `/gorevler?gorev=${late.id}` }),
    ]);

    expect(await runReminders(NOW)).toEqual({ dueSoon: 0, overdue: 0, meetings: 0 });
    expect(await prisma.notification.count()).toBe(3);
  });

  it("teslim tarihi değişirse yeni hatırlatma gider", async () => {
    const t = await task(emp, "2026-12-14");
    await runReminders(NOW);
    await prisma.task.update({ where: { id: t.id }, data: { dueDate: endOfDayFromInput("2026-12-15") } });
    expect((await runReminders(NOW)).overdue).toBe(1);
    expect(await prisma.notification.count({ where: { type: "TASK_OVERDUE" } })).toBe(2);
  });

  it("devre dışı çalışana ve tercihi kapalı olana gitmez", async () => {
    await task(emp, "2026-12-14");
    await task(emp2, "2026-12-14");
    await updateMember(admin, emp.memberId, { status: "DISABLED" });
    await updatePreferences(emp2.userId, { taskOverdue: false });
    expect((await runReminders(NOW)).overdue).toBe(0);
  });

  it("silinmiş projedeki görevler için hatırlatma gitmez", async () => {
    const project = await prisma.project.create({ data: { companyId: admin.companyId, name: "Eski", deletedAt: NOW } });
    await task(emp, "2026-12-14", { projectId: project.id });
    expect((await runReminders(NOW)).overdue).toBe(0);
  });
});

describe("Toplantı hatırlatmaları", () => {
  it("24 saat içindeki toplantı için düzenleyene ve katılımcılara bir kez gider", async () => {
    const m = await prisma.meeting.create({
      data: {
        companyId: admin.companyId,
        title: "Sprint planlama",
        startsAt: new Date("2026-12-17T07:00:00Z"), // yarın 10:00
        organizerId: admin.userId,
        participants: { create: [{ userId: emp.userId }, { userId: admin.userId }] },
      },
    });
    await prisma.meeting.create({ data: { companyId: admin.companyId, title: "Uzak", startsAt: new Date("2026-12-19T07:00:00Z"), organizerId: admin.userId } });
    await prisma.meeting.create({ data: { companyId: admin.companyId, title: "Geçmiş", startsAt: new Date("2026-12-16T07:00:00Z"), organizerId: admin.userId } });

    expect((await runReminders(NOW)).meetings).toBe(2);
    const sent = await notes("MEETING_REMINDER");
    expect(sent.map((n) => n.userId).sort()).toEqual([admin.userId, emp.userId].sort());
    expect(sent[0]).toMatchObject({ body: "Sprint planlama · Başlangıç: yarın, saat 10:00", link: `/toplantilar/${m.id}` });
    expect((await runReminders(NOW)).meetings).toBe(0);
  });
});

describe("Kullanıcı kapsamı", () => {
  it("kullanıcı uygulamayı açınca yalnızca kendi hatırlatmaları üretilir; 10 dakika içinde tekrar çalışmaz", async () => {
    await task(emp, "2026-12-14");
    await task(emp2, "2026-12-14");
    await prisma.task.create({ data: { companyId: other.companyId, title: "Rakip görevi", assigneeId: other.userId, dueDate: endOfDayFromInput("2026-12-14") } });

    await ensureUserReminders(emp.userId, emp.companyId, NOW);
    expect((await notes()).map((n) => n.userId)).toEqual([emp.userId]);

    await task(emp, "2026-12-13");
    await ensureUserReminders(emp.userId, emp.companyId, new Date(NOW.getTime() + 5 * 60_000));
    expect(await prisma.notification.count()).toBe(1);
    await ensureUserReminders(emp.userId, emp.companyId, new Date(NOW.getTime() + 11 * 60_000));
    expect(await prisma.notification.count()).toBe(2);
  });

  it("başka şirketin görevi kullanıcı kapsamına girmez", async () => {
    await prisma.task.create({ data: { companyId: other.companyId, title: "Rakip görevi", assigneeId: emp.userId, dueDate: endOfDayFromInput("2026-12-14") } });
    expect((await runReminders(NOW, { userId: emp.userId, companyId: emp.companyId })).overdue).toBe(0);
  });
});

describe("Zamanlayıcı ucu kimlik kontrolü", () => {
  const secret = "x".repeat(32);

  it("CRON_SECRET yoksa veya kısaysa uç kapalıdır (503)", () => {
    expect(() => authorizeCron(`Bearer ${secret}`, undefined)).toThrow(expect.objectContaining({ code: "NOT_CONFIGURED", status: 503 }));
    expect(() => authorizeCron("Bearer kisa", "kisa")).toThrow(expect.objectContaining({ code: "NOT_CONFIGURED" }));
  });

  it("yanlış, eksik veya Bearer olmayan başlık reddedilir (401); doğru değer kabul edilir", () => {
    for (const header of [null, "", secret, `Bearer ${secret}y`, `Bearer ${"y".repeat(32)}`, `Basic ${secret}`]) {
      expect(() => authorizeCron(header, secret)).toThrow(expect.objectContaining({ code: "UNAUTHENTICATED", status: 401 }));
    }
    expect(() => authorizeCron(`Bearer ${secret}`, secret)).not.toThrow();
    expect(() => authorizeCron(`bearer ${secret}`, secret)).not.toThrow();
  });
});
