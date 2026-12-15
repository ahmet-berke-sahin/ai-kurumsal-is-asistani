import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db/prisma";
import { AppError } from "@/lib/errors";
import {
  acceptInvitation,
  createCompany,
  createInvitation,
  hashToken,
  listUserCompanies,
  updateMember,
} from "@/services/company.service";
import { actorFor, addMember, createUser, resetDatabase } from "../support/db";

async function expectAppError(promise: Promise<unknown>, code: AppError["code"]) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(AppError);
  expect((error as AppError).code).toBe(code);
}

describe("Şirket oluşturma", () => {
  beforeEach(resetDatabase);

  it("oluşturan kullanıcı ADMIN olur, AI bütçesi ve denetim kaydı oluşur", async () => {
    const user = await createUser("Ece Demir");
    const company = await createCompany(user.id, { name: "Nova Teknoloji" });

    expect(company.slug).toBe("nova-teknoloji");
    const actor = await actorFor(user.id, company.id);
    expect(actor.role).toBe("ADMIN");
    expect(await prisma.aIUsageBudget.count({ where: { companyId: company.id } })).toBe(1);
    expect(
      await prisma.auditLog.count({ where: { companyId: company.id, action: "company.create" } }),
    ).toBe(1);
  });

  it("aynı isimli şirketler benzersiz slug alır", async () => {
    const user = await createUser();
    const a = await createCompany(user.id, { name: "Nova" });
    const b = await createCompany(user.id, { name: "Nova" });
    expect(a.slug).not.toBe(b.slug);
  });

  it("bir kullanıcı birden fazla şirkete üye olabilir", async () => {
    const user = await createUser();
    await createCompany(user.id, { name: "Birinci" });
    await createCompany(user.id, { name: "İkinci" });
    const companies = await listUserCompanies(user.id);
    expect(companies.map((c) => c.name).sort()).toEqual(["Birinci", "İkinci"]);
  });
});

describe("Rol kontrolü", () => {
  beforeEach(resetDatabase);

  async function setup() {
    const admin = await createUser("Admin");
    const company = await createCompany(admin.id, { name: "Nova" });
    const adminActor = await actorFor(admin.id, company.id);
    const managerUser = await createUser("Yönetici");
    const manager = await addMember(managerUser.id, company.id, "MANAGER");
    const employeeUser = await createUser("Çalışan");
    const employee = await addMember(employeeUser.id, company.id, "EMPLOYEE");
    return { company, adminActor, manager, employee };
  }

  it("EMPLOYEE ve MANAGER davet oluşturamaz", async () => {
    const { manager, employee } = await setup();
    await expectAppError(createInvitation(employee, { email: "x@y.com", role: "EMPLOYEE" }), "FORBIDDEN");
    await expectAppError(createInvitation(manager, { email: "x@y.com", role: "EMPLOYEE" }), "FORBIDDEN");
  });

  it("EMPLOYEE başkasının rolünü değiştiremez", async () => {
    const { manager, employee } = await setup();
    await expectAppError(updateMember(employee, manager.memberId, { role: "EMPLOYEE" }), "FORBIDDEN");
  });

  it("ADMIN rol değiştirebilir ve işlem denetim kaydına yazılır", async () => {
    const { adminActor, employee } = await setup();
    const updated = await updateMember(adminActor, employee.memberId, { role: "MANAGER" });
    expect(updated.role).toBe("MANAGER");
    expect(
      await prisma.auditLog.count({ where: { action: "member.role-change", entityId: employee.memberId } }),
    ).toBe(1);
  });

  it("kullanıcı kendi rolünü değiştiremez", async () => {
    const { adminActor } = await setup();
    await expectAppError(updateMember(adminActor, adminActor.memberId, { role: "EMPLOYEE" }), "FORBIDDEN");
  });

  it("başka aktif ADMIN varken bir ADMIN düşürülebilir", async () => {
    const { company, adminActor } = await setup();
    const secondAdminUser = await createUser("İkinci Admin");
    const secondAdmin = await addMember(secondAdminUser.id, company.id, "ADMIN");

    const updated = await updateMember(secondAdmin, adminActor.memberId, { role: "EMPLOYEE" });
    expect(updated.role).toBe("EMPLOYEE");
  });

  it("şirketteki son aktif ADMIN düşürülemez ve devre dışı bırakılamaz", async () => {
    const { company, adminActor } = await setup();
    // İkinci admin devre dışı bırakılır → adminActor tek aktif admin kalır.
    const secondAdminUser = await createUser("İkinci Admin");
    const secondAdmin = await addMember(secondAdminUser.id, company.id, "ADMIN");
    await updateMember(adminActor, secondAdmin.memberId, { status: "DISABLED" });

    // Savunma derinliği: devre dışı bir admin oturumu bir şekilde istek atsa bile
    // son aktif admin korunur (normalde devre dışı üye şirket bağlamı alamaz).
    await expectAppError(updateMember(secondAdmin, adminActor.memberId, { role: "EMPLOYEE" }), "CONFLICT");
    await expectAppError(updateMember(secondAdmin, adminActor.memberId, { status: "DISABLED" }), "CONFLICT");

    const stillAdmin = await prisma.companyMember.findUniqueOrThrow({ where: { id: adminActor.memberId } });
    expect(stillAdmin).toMatchObject({ role: "ADMIN", status: "ACTIVE" });
  });

  it("devre dışı bırakılan üyenin aktif şirket bağlamı temizlenir", async () => {
    const { company, adminActor, employee } = await setup();
    await prisma.session.create({
      data: {
        id: "s1",
        token: "t1",
        userId: employee.userId,
        activeCompanyId: company.id,
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    await updateMember(adminActor, employee.memberId, { status: "DISABLED" });
    const session = await prisma.session.findUniqueOrThrow({ where: { id: "s1" } });
    expect(session.activeCompanyId).toBeNull();
  });
});

describe("Davet sistemi", () => {
  beforeEach(resetDatabase);

  async function setup() {
    const admin = await createUser("Admin", "admin@nova.test");
    const company = await createCompany(admin.id, { name: "Nova" });
    const adminActor = await actorFor(admin.id, company.id);
    return { company, adminActor };
  }

  it("veritabanında ham token değil yalnızca hash'i saklanır", async () => {
    const { adminActor } = await setup();
    const { token, invitation } = await createInvitation(adminActor, { email: "yeni@nova.test", role: "EMPLOYEE" });
    const stored = await prisma.invitation.findUniqueOrThrow({ where: { id: invitation.id } });
    expect(stored.tokenHash).toBe(hashToken(token));
    expect(stored.tokenHash).not.toContain(token);

    // Hiçbir tabloda ham token bulunmamalı (bildirim bağlantıları dahil).
    const notifications = await prisma.notification.findMany();
    expect(notifications.every((n) => !n.link?.includes(token))).toBe(true);
  });

  it("davet doğru e-postayla kabul edilir ve kullanıcı davetteki rolle katılır", async () => {
    const { company, adminActor } = await setup();
    const { token } = await createInvitation(adminActor, { email: "yeni@nova.test", role: "MANAGER" });
    const invitee = await createUser("Yeni", "yeni@nova.test");

    const result = await acceptInvitation(invitee, { token });
    expect(result.companyId).toBe(company.id);
    expect((await actorFor(invitee.id, company.id)).role).toBe("MANAGER");
  });

  it("davet farklı e-postaya sahip kullanıcı tarafından kabul edilemez", async () => {
    const { adminActor } = await setup();
    const { token } = await createInvitation(adminActor, { email: "yeni@nova.test", role: "EMPLOYEE" });
    const stranger = await createUser("Yabancı", "yabanci@baska.test");
    await expectAppError(acceptInvitation(stranger, { token }), "FORBIDDEN");
  });

  it("bir davet iki kez kullanılamaz", async () => {
    const { adminActor } = await setup();
    const { token } = await createInvitation(adminActor, { email: "yeni@nova.test", role: "EMPLOYEE" });
    const invitee = await createUser("Yeni", "yeni@nova.test");
    await acceptInvitation(invitee, { token });
    await expectAppError(acceptInvitation(invitee, { token }), "CONFLICT");
  });

  it("süresi dolmuş davet reddedilir", async () => {
    const { adminActor } = await setup();
    const { token, invitation } = await createInvitation(adminActor, { email: "yeni@nova.test", role: "EMPLOYEE" });
    await prisma.invitation.update({ where: { id: invitation.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    const invitee = await createUser("Yeni", "yeni@nova.test");
    await expectAppError(acceptInvitation(invitee, { token }), "CONFLICT");
  });

  it("geçersiz token için NOT_FOUND döner", async () => {
    await setup();
    const user = await createUser();
    await expectAppError(acceptInvitation(user, { token: "a".repeat(43) }), "NOT_FOUND");
  });
});
