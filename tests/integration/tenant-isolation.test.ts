import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db/prisma";
import { AppError } from "@/lib/errors";
import { resolveMembership } from "@/lib/tenant/resolve";
import {
  createCompany,
  createInvitation,
  getCompany,
  listInvitations,
  listMembers,
  revokeInvitation,
  switchActiveCompany,
  updateMember,
  type Actor,
} from "@/services/company.service";
import { actorFor, addMember, createSession, createUser, resetDatabase } from "../support/db";

/**
 * ÇOK ŞİRKETLİ VERİ İZOLASYONU
 *
 * İki bağımsız şirket kurulur. A şirketinin kullanıcısı, B şirketinin
 * kimliklerini (companyId, memberId, invitationId) bilse bile hiçbir veriye
 * erişememeli ve hiçbir değişiklik yapamamalıdır.
 */
describe("Şirketler arası veri izolasyonu", () => {
  let actorA: Actor;
  let actorB: Actor;
  let companyBId: string;
  let employeeBMemberId: string;
  let invitationBId: string;

  beforeEach(async () => {
    await resetDatabase();
    const userA = await createUser("A Yöneticisi");
    const companyA = await createCompany(userA.id, { name: "Şirket A" });
    actorA = await actorFor(userA.id, companyA.id);

    const userB = await createUser("B Yöneticisi");
    const companyB = await createCompany(userB.id, { name: "Şirket B" });
    companyBId = companyB.id;
    actorB = await actorFor(userB.id, companyB.id);

    const employeeB = await createUser("B Çalışanı");
    employeeBMemberId = (await addMember(employeeB.id, companyB.id, "EMPLOYEE")).memberId;

    invitationBId = (await createInvitation(actorB, { email: "aday@b.test", role: "EMPLOYEE" })).invitation.id;
  });

  it("üye listesi yalnızca aktif şirketin üyelerini içerir", async () => {
    const membersA = await listMembers(actorA);
    expect(membersA).toHaveLength(1);
    expect(membersA[0].user.name).toBe("A Yöneticisi");

    const membersB = await listMembers(actorB);
    expect(membersB.map((m) => m.user.name).sort()).toEqual(["B Yöneticisi", "B Çalışanı"].sort());
  });

  it("A şirketinin yöneticisi, B şirketinin üyesinin rolünü değiştiremez", async () => {
    const error = await updateMember(actorA, employeeBMemberId, { role: "ADMIN" }).catch((e) => e);
    expect(error).toBeInstanceOf(AppError);
    expect(error.code).toBe("NOT_FOUND");

    const member = await prisma.companyMember.findUniqueOrThrow({ where: { id: employeeBMemberId } });
    expect(member.role).toBe("EMPLOYEE");
  });

  it("A şirketinin yöneticisi, B şirketinin davetlerini göremez ve iptal edemez", async () => {
    expect(await listInvitations(actorA)).toHaveLength(0);

    const error = await revokeInvitation(actorA, invitationBId).catch((e) => e);
    expect(error).toBeInstanceOf(AppError);
    expect(error.code).toBe("NOT_FOUND");

    const invitation = await prisma.invitation.findUniqueOrThrow({ where: { id: invitationBId } });
    expect(invitation.status).toBe("PENDING");
  });

  it("sahte companyId içeren bir Actor bile üyelik doğrulamasından geçemez", async () => {
    // İstemcinin companyId'yi B olarak "iddia ettiği" senaryo:
    const membership = await resolveMembership(actorA.userId, companyBId);
    // B'ye üyelik olmadığı için kendi şirketine (A) düşer — B'ye asla erişmez.
    expect(membership?.companyId).toBe(actorA.companyId);
  });

  it("üye olunmayan şirkete geçiş yapılamaz", async () => {
    const session = await createSession(actorA.userId, actorA.companyId);
    const error = await switchActiveCompany(actorA.userId, session.id, companyBId).catch((e) => e);
    expect(error).toBeInstanceOf(AppError);
    expect(error.code).toBe("FORBIDDEN");

    const after = await prisma.session.findUniqueOrThrow({ where: { id: session.id } });
    expect(after.activeCompanyId).toBe(actorA.companyId);
  });

  it("başka kullanıcının oturumunun aktif şirketi değiştirilemez", async () => {
    const sessionB = await createSession(actorB.userId, actorB.companyId);
    // A, kendi üyesi olduğu şirkete geçişi B'nin oturum kimliğiyle denerse güncelleme bulunamaz.
    await expect(switchActiveCompany(actorA.userId, sessionB.id, actorA.companyId)).rejects.toThrow();
    const after = await prisma.session.findUniqueOrThrow({ where: { id: sessionB.id } });
    expect(after.activeCompanyId).toBe(actorB.companyId);
  });

  it("devre dışı bırakılan üye o şirketin bağlamına erişemez", async () => {
    const employee = await prisma.companyMember.findUniqueOrThrow({ where: { id: employeeBMemberId } });
    await updateMember(actorB, employeeBMemberId, { status: "DISABLED" });
    expect(await resolveMembership(employee.userId, companyBId)).toBeNull();
  });

  it("silinmiş (soft delete) şirket bağlam olarak çözülmez ve bilgileri okunamaz", async () => {
    await prisma.company.update({ where: { id: companyBId }, data: { deletedAt: new Date() } });
    expect(await resolveMembership(actorB.userId, companyBId)).toBeNull();
    const error = await getCompany(actorB).catch((e) => e);
    expect(error.code).toBe("NOT_FOUND");
  });
});
