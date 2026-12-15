import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db/prisma";
import { AppError } from "@/lib/errors";
import { createCompany } from "@/services/company.service";
import {
  countUnread,
  getPreferences,
  listNotifications,
  markAllRead,
  notify,
  setRead,
  updatePreferences,
} from "@/services/notification.service";
import { createUser, resetDatabase } from "../support/db";

describe("Bildirim servisi", () => {
  let aliceId: string;
  let bobId: string;
  let companyA: string;
  let companyB: string;

  beforeEach(async () => {
    await resetDatabase();
    const alice = await createUser("Alice");
    const bob = await createUser("Bob");
    aliceId = alice.id;
    bobId = bob.id;
    companyA = (await createCompany(aliceId, { name: "Alfa" })).id;
    companyB = (await createCompany(aliceId, { name: "Beta" })).id;
  });

  it("yalnızca aktif şirketin ve şirketsiz bildirimleri gösterir", async () => {
    await notify({ userId: aliceId, companyId: companyA, type: "SYSTEM", title: "A" });
    await notify({ userId: aliceId, companyId: companyB, type: "SYSTEM", title: "B" });
    await notify({ userId: aliceId, companyId: null, type: "COMPANY_INVITATION", title: "Davet" });

    const inA = await listNotifications(aliceId, companyA);
    expect(inA.items.map((n) => n.title).sort()).toEqual(["A", "Davet"]);
    expect(await countUnread(aliceId, companyA)).toBe(2);
    expect(await countUnread(aliceId, null)).toBe(1);
  });

  it("başka kullanıcının bildirimini okundu yapamaz", async () => {
    await notify({ userId: bobId, companyId: companyA, type: "SYSTEM", title: "Bob'a özel" });
    const bobs = await prisma.notification.findFirstOrThrow({ where: { userId: bobId } });

    await expect(setRead(aliceId, bobs.id, true)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(setRead(aliceId, bobs.id, true)).rejects.toBeInstanceOf(AppError);
    expect((await prisma.notification.findUniqueOrThrow({ where: { id: bobs.id } })).readAt).toBeNull();
  });

  it("okundu / okunmadı geçişi ve tümünü okundu yapma", async () => {
    await notify({ userId: aliceId, companyId: companyA, type: "SYSTEM", title: "1" });
    await notify({ userId: aliceId, companyId: companyA, type: "SYSTEM", title: "2" });
    await notify({ userId: aliceId, companyId: companyB, type: "SYSTEM", title: "diğer şirket" });
    const [first] = (await listNotifications(aliceId, companyA)).items;

    await setRead(aliceId, first.id, true);
    expect(await countUnread(aliceId, companyA)).toBe(1);
    await setRead(aliceId, first.id, false);
    expect(await countUnread(aliceId, companyA)).toBe(2);

    expect(await markAllRead(aliceId, companyA)).toBe(2);
    expect(await countUnread(aliceId, companyA)).toBe(0);
    // Diğer şirketin bildirimi etkilenmez.
    expect(await countUnread(aliceId, companyB)).toBe(1);
  });

  it("kapatılan bildirim türü oluşturulmaz; davet ve sistem bildirimleri her zaman gönderilir", async () => {
    await updatePreferences(aliceId, { taskAssigned: false });
    expect((await getPreferences(aliceId)).taskAssigned).toBe(false);

    expect(await notify({ userId: aliceId, companyId: companyA, type: "TASK_ASSIGNED", title: "x" })).toBe(false);
    expect(await notify({ userId: aliceId, companyId: companyA, type: "TASK_OVERDUE", title: "y" })).toBe(true);
    expect(await notify({ userId: aliceId, type: "COMPANY_INVITATION", title: "z" })).toBe(true);
    expect(await prisma.notification.count({ where: { userId: aliceId } })).toBe(2);
  });

  it("imleç (cursor) ile sayfalama tekrar veya atlama yapmaz", async () => {
    for (let i = 0; i < 5; i++) {
      await prisma.notification.create({
        data: { userId: aliceId, companyId: companyA, type: "SYSTEM", title: `n${i}`, createdAt: new Date(Date.now() - i * 1000) },
      });
    }
    const p1 = await listNotifications(aliceId, companyA, { limit: 2 });
    const p2 = await listNotifications(aliceId, companyA, { limit: 2, cursor: p1.nextCursor! });
    const p3 = await listNotifications(aliceId, companyA, { limit: 2, cursor: p2.nextCursor! });
    expect([...p1.items, ...p2.items, ...p3.items].map((n) => n.title)).toEqual(["n0", "n1", "n2", "n3", "n4"]);
    expect(p3.nextCursor).toBeNull();
  });
});
