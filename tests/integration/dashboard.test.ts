import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db/prisma";
import { addDays, startOfDay } from "@/lib/utils/dates";
import { createCompany, type Actor } from "@/services/company.service";
import { getDashboard } from "@/services/dashboard.service";
import { actorFor, addMember, createUser, resetDatabase } from "../support/db";

/** Sabit "şimdi": 15 Aralık 2026, İstanbul 14:00 (UTC 11:00). */
const NOW = new Date("2026-12-15T11:00:00Z");

describe("Dashboard servisi", () => {
  let me: Actor;
  let colleague: Actor;
  let otherCompanyActor: Actor;

  beforeEach(async () => {
    await resetDatabase();
    const meUser = await createUser("Ben");
    const colleagueUser = await createUser("İş Arkadaşı");
    const company = await createCompany(meUser.id, { name: "Alfa" });
    me = await actorFor(meUser.id, company.id);
    colleague = await addMember(colleagueUser.id, company.id, "EMPLOYEE");
    const other = await createCompany(meUser.id, { name: "Beta" });
    otherCompanyActor = await actorFor(meUser.id, other.id);
  });

  async function task(actor: Actor, data: { status: "TODO" | "IN_PROGRESS" | "WAITING" | "DONE"; dueDate?: Date; completedAt?: Date; deletedAt?: Date }) {
    return prisma.task.create({
      data: { id: randomUUID(), companyId: actor.companyId, title: "Görev", assigneeId: actor.userId, creatorId: actor.userId, ...data },
    });
  }

  it("istatistikler yalnızca kullanıcının bu şirketteki görevlerini sayar", async () => {
    const today = startOfDay(NOW);
    await task(me, { status: "DONE", completedAt: new Date(NOW.getTime() - 3_600_000) }); // bugün
    await task(me, { status: "DONE", completedAt: addDays(today, -2) }); // bu hafta
    await task(me, { status: "IN_PROGRESS", dueDate: addDays(NOW, 2) });
    await task(me, { status: "WAITING", dueDate: addDays(NOW, -1) }); // gecikmiş
    await task(me, { status: "TODO" });
    await task(me, { status: "TODO", deletedAt: NOW }); // silinmiş → sayılmaz
    await task(colleague, { status: "IN_PROGRESS" }); // başka kullanıcı
    await task(otherCompanyActor, { status: "IN_PROGRESS" }); // başka şirket

    const d = await getDashboard(me, NOW);
    expect(d.stats).toMatchObject({ completedToday: 1, inProgress: 1, waiting: 1, todo: 1, overdue: 1 });
    expect(d.weeklyTotals.completedTasks).toBe(2);
    expect(d.weekly).toHaveLength(7);
    expect(d.weekly.at(-1)?.key).toBe("2026-12-15");
    expect(d.overdueTasks).toHaveLength(1);
    expect(d.inProgressTasks).toHaveLength(2); // IN_PROGRESS + WAITING
  });

  it("gün sınırı İstanbul saatine göre hesaplanır", async () => {
    // İstanbul'da 15 Aralık 00:30 = UTC 14 Aralık 21:30 → "bugün" sayılmalı.
    await task(me, { status: "DONE", completedAt: new Date("2026-12-14T21:30:00Z") });
    // İstanbul'da 14 Aralık 23:30 = UTC 14 Aralık 20:30 → dün.
    await task(me, { status: "DONE", completedAt: new Date("2026-12-14T20:30:00Z") });
    const d = await getDashboard(me, NOW);
    expect(d.stats.completedToday).toBe(1);
  });

  it("projeler üyeliğe göre listelenir ve ilerleme görevlerden hesaplanır", async () => {
    const mine = await prisma.project.create({
      data: { companyId: me.companyId, name: "Benim projem", status: "ACTIVE", ownerId: colleague.userId, members: { create: { userId: me.userId } } },
    });
    await prisma.project.create({ data: { companyId: me.companyId, name: "Üye olmadığım", status: "ACTIVE", ownerId: colleague.userId } });
    for (const status of ["DONE", "DONE", "TODO", "IN_PROGRESS"] as const) {
      await prisma.task.create({ data: { companyId: me.companyId, projectId: mine.id, title: "t", status, creatorId: colleague.userId } });
    }
    const d = await getDashboard(me, NOW);
    expect(d.projects).toEqual([expect.objectContaining({ name: "Benim projem", totalTasks: 4, doneTasks: 2, progress: 50 })]);
  });

  it("yalnızca katıldığı yaklaşan toplantılar ve kendi iş kayıtları görünür", async () => {
    await prisma.meeting.create({
      data: { companyId: me.companyId, title: "Katıldığım", startsAt: addDays(NOW, 1), organizerId: colleague.userId, participants: { create: { userId: me.userId } } },
    });
    await prisma.meeting.create({ data: { companyId: me.companyId, title: "Davetsiz", startsAt: addDays(NOW, 1), organizerId: colleague.userId } });
    await prisma.meeting.create({ data: { companyId: me.companyId, title: "Geçmiş", startsAt: addDays(NOW, -1), organizerId: me.userId } });
    await prisma.workLog.create({ data: { companyId: me.companyId, userId: me.userId, title: "Benim", content: "x", workDate: new Date("2026-12-15") } });
    await prisma.workLog.create({ data: { companyId: me.companyId, userId: colleague.userId, title: "Onun", content: "y", workDate: new Date("2026-12-15") } });

    const d = await getDashboard(me, NOW);
    expect(d.upcomingMeetings.map((m) => m.title)).toEqual(["Katıldığım"]);
    expect(d.recentWorkLogs.map((w) => w.title)).toEqual(["Benim"]);
    expect(d.weekly.at(-1)?.workLogs).toBe(1);
  });
});
