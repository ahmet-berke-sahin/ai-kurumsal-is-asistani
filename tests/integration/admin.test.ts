import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db/prisma";
import { AppError } from "@/lib/errors";
import { taskSchema, workLogSchema, noteSchema, projectSchema } from "@/lib/validations/work";
import { companyOverview, listAuditLogs } from "@/services/admin.service";
import { visibleTaskWhere } from "@/services/access";
import { createCompany, setCompanyLogo, updateCompany, updateMember, type Actor } from "@/services/company.service";
import { createNote } from "@/services/note.service";
import { createProject } from "@/services/project.service";
import { createReport, getReport, reportSubjects } from "@/services/report.service";
import { createTask } from "@/services/task.service";
import { addTeamMember, createTeam, deleteTeam, listTeams, removeTeamMember, setTeamLead, teamWorkload, updateTeam } from "@/services/team.service";
import { createWorkLog } from "@/services/worklog.service";
import { actorFor, addMember, createUser, resetDatabase } from "../support/db";

/**
 * Aşama 5 — şirket yönetimi: ekipler, şirket ayarları, denetim kaydı, admin özeti,
 * çalışan/ekip/şirket raporları. Özellikle yetki ve gizlilik kuralları test edilir.
 */

const NOW = new Date("2026-12-16T09:00:00Z");
const LOGO = `data:image/webp;base64,${"A".repeat(200)}`;

async function code(promise: Promise<unknown>) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(AppError);
  return (error as AppError).code;
}

let admin: Actor;
let manager: Actor;
let emp: Actor;
let emp2: Actor;
let other: Actor; // başka şirketin admini

beforeEach(async () => {
  await resetDatabase();
  const a = await createUser("Selin Admin");
  const company = await createCompany(a.id, { name: "Nova" });
  admin = await actorFor(a.id, company.id);
  manager = await addMember((await createUser("Mert Yönetici")).id, company.id, "MANAGER");
  emp = await addMember((await createUser("Burak Çalışan")).id, company.id, "EMPLOYEE");
  emp2 = await addMember((await createUser("Zeynep Çalışan")).id, company.id, "EMPLOYEE");
  const o = await createUser("Diğer Admin");
  const otherCompany = await createCompany(o.id, { name: "Rakip" });
  other = await actorFor(o.id, otherCompany.id);
});

/** Mert'in lideri olduğu, Burak'ın üyesi olduğu ekip. Zeynep ekipte değil. */
async function productTeam() {
  const team = await createTeam(admin, { name: "Ürün Ekibi" });
  await addTeamMember(admin, team.id, { memberId: manager.memberId, isLead: true });
  await addTeamMember(admin, team.id, { memberId: emp.memberId, isLead: false });
  return team;
}

describe("Ekipler", () => {
  it("yalnızca ADMIN ekip oluşturur; ad benzersizdir (büyük/küçük harf duyarsız) ve işlem denetime yazılır", async () => {
    const team = await createTeam(admin, { name: "Ürün Ekibi", description: "Mobil" });
    expect(await code(createTeam(admin, { name: "ürün ekibi" }))).toBe("CONFLICT");
    expect(await code(createTeam(manager, { name: "Yeni" }))).toBe("FORBIDDEN");
    expect(await code(createTeam(emp, { name: "Yeni" }))).toBe("FORBIDDEN");
    await updateTeam(admin, team.id, { name: "Ürün" });
    expect(await prisma.auditLog.count({ where: { companyId: admin.companyId, action: { in: ["team.create", "team.update"] } } })).toBe(2);
  });

  it("ekip lideri yalnızca yönetici rollerinden olabilir; devre dışı çalışan ve başka şirketin üyesi eklenemez", async () => {
    const team = await createTeam(admin, { name: "Ürün" });
    expect(await code(addTeamMember(admin, team.id, { memberId: emp.memberId, isLead: true }))).toBe("VALIDATION_ERROR");
    await addTeamMember(admin, team.id, { memberId: emp.memberId, isLead: false });
    expect(await code(addTeamMember(admin, team.id, { memberId: emp.memberId, isLead: false }))).toBe("CONFLICT");
    expect(await code(setTeamLead(admin, team.id, emp.memberId, true))).toBe("VALIDATION_ERROR");

    await updateMember(admin, emp2.memberId, { status: "DISABLED" });
    expect(await code(addTeamMember(admin, team.id, { memberId: emp2.memberId, isLead: false }))).toBe("VALIDATION_ERROR");
    expect(await code(addTeamMember(admin, team.id, { memberId: other.memberId, isLead: false }))).toBe("NOT_FOUND");

    // Başka şirketin admini bu ekibe dokunamaz.
    expect(await code(addTeamMember(other, team.id, { memberId: other.memberId, isLead: false }))).toBe("NOT_FOUND");
    expect(await code(deleteTeam(other, team.id))).toBe("NOT_FOUND");
  });

  it("ekip yöneticisi yalnızca lideri olduğu ekipleri görür; çalışan ekip listesine erişemez", async () => {
    await productTeam();
    await createTeam(admin, { name: "Satış" });
    expect((await listTeams(admin)).map((t) => t.name)).toEqual(["Satış", "Ürün Ekibi"]);
    expect((await listTeams(manager)).map((t) => t.name)).toEqual(["Ürün Ekibi"]);
    expect(await code(listTeams(emp))).toBe("FORBIDDEN");
    expect(await listTeams(other)).toHaveLength(0);
  });

  it("liderlik ekip görevlerini görmeyi sağlar; rol Çalışan'a düşürülünce liderlik kalkar", async () => {
    const team = await productTeam();
    const task = await createTask(admin, taskSchema.parse({ title: "Burak'ın görevi", assigneeId: emp.userId }));
    const sees = async () => prisma.task.count({ where: { AND: [await visibleTaskWhere(manager), { id: task.id }] } });
    expect(await sees()).toBe(1);

    await setTeamLead(admin, team.id, manager.memberId, false);
    expect(await sees()).toBe(0);
    await setTeamLead(admin, team.id, manager.memberId, true);
    expect(await sees()).toBe(1);

    await updateMember(admin, manager.memberId, { role: "EMPLOYEE" });
    expect(await prisma.teamMember.count({ where: { memberId: manager.memberId, isLead: true } })).toBe(0);
  });

  it("ekip silinince projeler korunur, yalnızca bağlantı kalkar; üye çıkarma denetime yazılır", async () => {
    const team = await productTeam();
    const project = await createProject(admin, projectSchema.parse({ name: "Mobil", teamId: team.id }));
    await removeTeamMember(admin, team.id, emp.memberId);
    await deleteTeam(admin, team.id);
    const p = await prisma.project.findUniqueOrThrow({ where: { id: project.id } });
    expect(p.teamId).toBeNull();
    expect(p.deletedAt).toBeNull();
    const actions = (await prisma.auditLog.findMany({ where: { companyId: admin.companyId, action: { startsWith: "team." } } })).map((a) => a.action);
    expect(actions).toEqual(expect.arrayContaining(["team.member-remove", "team.delete"]));
  });

  it("ekip iş yükü görev sayılarından hesaplanır", async () => {
    await productTeam();
    await createTask(admin, taskSchema.parse({ title: "Açık", assigneeId: emp.userId }));
    await createTask(admin, taskSchema.parse({ title: "Geciken", assigneeId: emp.userId, dueDate: "2026-12-01" }));
    const done = await createTask(admin, taskSchema.parse({ title: "Biten", assigneeId: emp.userId }));
    await prisma.task.update({ where: { id: done.id }, data: { status: "DONE", completedAt: new Date("2026-12-15T10:00:00Z") } });
    const w = await teamWorkload(manager, [emp.userId], NOW);
    expect(w.get(emp.userId)).toEqual({ userId: emp.userId, openTasks: 2, overdueTasks: 1, completedLast7Days: 1 });
  });
});

describe("Şirket ayarları ve çalışan bilgileri", () => {
  it("şirket bilgilerini ve logosunu yalnızca ADMIN değiştirir; değişiklik denetime yazılır", async () => {
    await updateCompany(admin, { name: "Nova Teknoloji", description: "Yazılım" });
    await setCompanyLogo(admin, LOGO);
    const c = await prisma.company.findUniqueOrThrow({ where: { id: admin.companyId } });
    expect(c).toMatchObject({ name: "Nova Teknoloji", description: "Yazılım", logoUrl: LOGO });

    expect(await code(updateCompany(manager, { name: "X" }))).toBe("FORBIDDEN");
    expect(await code(setCompanyLogo(emp, null))).toBe("FORBIDDEN");
    await setCompanyLogo(admin, null);
    expect((await prisma.company.findUniqueOrThrow({ where: { id: admin.companyId } })).logoUrl).toBeNull();

    const actions = (await prisma.auditLog.findMany({ where: { companyId: admin.companyId, action: { startsWith: "company." } } })).map((a) => a.action);
    expect(actions).toEqual(expect.arrayContaining(["company.update", "company.logo-update", "company.logo-remove"]));
    // Başka şirket etkilenmez.
    expect((await prisma.company.findUniqueOrThrow({ where: { id: other.companyId } })).name).toBe("Rakip");
  });

  it("ADMIN unvan düzenler (kendi unvanı dahil); kendi rolünü yine değiştiremez; diğer roller unvan değiştiremez", async () => {
    await updateMember(admin, emp.memberId, { jobTitle: "Tasarımcı" });
    await updateMember(admin, admin.memberId, { jobTitle: "Kurucu" });
    expect(await code(updateMember(admin, admin.memberId, { role: "EMPLOYEE" }))).toBe("FORBIDDEN");
    expect(await code(updateMember(manager, emp.memberId, { jobTitle: "X" }))).toBe("FORBIDDEN");
    await updateMember(admin, emp.memberId, { jobTitle: null });
    expect((await prisma.companyMember.findUniqueOrThrow({ where: { id: emp.memberId } })).jobTitle).toBeNull();
  });
});

describe("Denetim kaydı ve admin özeti", () => {
  it("denetim kaydı yalnızca ADMIN'e ve yalnızca kendi şirketine açıktır; açıklamalar okunabilir", async () => {
    await updateMember(admin, emp.memberId, { role: "MANAGER" });
    await createTeam(admin, { name: "Ürün" });
    await createTeam(other, { name: "Rakip ekibi" });

    const all = await listAuditLogs(admin, {});
    expect(all.items.map((i) => i.action)).toEqual(["team.create", "member.role-change", "company.create"]);
    expect(all.items[1]).toMatchObject({ label: "Rol değiştirildi", detail: "Burak Çalışan: Çalışan → Ekip Yöneticisi" });
    expect(all.items[0].detail).toBe("Ürün");
    expect(JSON.stringify(all)).not.toContain("Rakip ekibi");

    const members = await listAuditLogs(admin, { category: "member" });
    expect(members.items.map((i) => i.action)).toEqual(["member.role-change"]);

    expect(await code(listAuditLogs(manager, {}))).toBe("FORBIDDEN");
    expect(await code(listAuditLogs(emp, {}))).toBe("FORBIDDEN");
  });

  it("admin özeti şirket sayılarını verir; iş kaydı içeriği içermez; başka şirket sayılmaz", async () => {
    await createTask(admin, taskSchema.parse({ title: "Geciken", assigneeId: emp.userId, dueDate: "2026-12-01" }));
    await createTask(admin, taskSchema.parse({ title: "Atanmamış", assigneeId: null }));
    await createWorkLog(emp, workLogSchema.parse({ title: "GİZLİ BAŞLIK", content: "Gizli içerik", workDate: "2026-12-15" }));
    await createTask(other, taskSchema.parse({ title: "Rakip görevi" }));

    const o = await companyOverview(admin, NOW);
    expect(o.members).toMatchObject({ active: 4, disabled: 0, byRole: { ADMIN: 1, MANAGER: 1, EMPLOYEE: 2 } });
    expect(o.tasks).toMatchObject({ open: 2, overdue: 1, unassigned: 1 });
    expect(o.workLogsLast7Days).toBe(1);
    expect(o.series).toHaveLength(14);
    expect(JSON.stringify(o)).not.toMatch(/GİZLİ|Gizli içerik/);

    expect(await code(companyOverview(manager, NOW))).toBe("FORBIDDEN");
  });
});

describe("Çalışan, ekip ve şirket raporları", () => {
  async function seedWork() {
    await productTeam();
    const t = await createTask(admin, taskSchema.parse({ title: "Burak tamamladı", assigneeId: emp.userId }));
    await prisma.task.update({ where: { id: t.id }, data: { status: "DONE", completedAt: new Date("2026-12-15T10:00:00Z") } });
    await createTask(admin, taskSchema.parse({ title: "Burak açık", assigneeId: emp.userId, dueDate: "2026-12-10" }));
    await createTask(admin, taskSchema.parse({ title: "Zeynep açık", assigneeId: emp2.userId }));
    await createWorkLog(emp, workLogSchema.parse({ title: "BURAK GİZLİ KAYIT", content: "Gizli içerik", workDate: "2026-12-15", completedItems: ["madde"] }));
    await createWorkLog(emp2, workLogSchema.parse({ title: "ZEYNEP KAYDI", content: "İçerik", workDate: "2026-12-14" }));
    await createNote(emp, noteSchema.parse({ title: "ÖZEL NOT", content: "Kimse görmemeli", visibility: "PRIVATE" }));
    await createTask(other, taskSchema.parse({ title: "Rakip görevi" }));
  }
  const range = { from: "2026-12-10", to: "2026-12-16" };

  it("çalışan raporu: iş kayıtları yalnızca adet; başlık, içerik ve özel notlar rapora girmez", async () => {
    await seedWork();
    const { id } = await createReport(admin, { type: "EMPLOYEE", ...range, memberId: emp.memberId }, NOW);
    const r = await getReport(admin, id);
    expect(r.title).toContain("Burak Çalışan");
    expect(r.data.kind).toBe("employee");
    expect(r.data.workLogDetail).toBe(false);
    expect(r.data.workLogs).toEqual([]);
    expect(r.data.totals).toMatchObject({ completedTasks: 1, openTasks: 1, overdueTasks: 1, workLogs: 1 });
    expect(JSON.stringify(r.data)).not.toMatch(/GİZLİ|Gizli içerik|ÖZEL NOT|Kimse görmemeli|ZEYNEP|Rakip/);
  });

  it("ekip yöneticisi yalnızca kendi ekibinin üyeleri için rapor oluşturur; çalışan oluşturamaz", async () => {
    await seedWork();
    await createReport(manager, { type: "EMPLOYEE", ...range, memberId: emp.memberId }, NOW);
    expect(await code(createReport(manager, { type: "EMPLOYEE", ...range, memberId: emp2.memberId }, NOW))).toBe("NOT_FOUND");
    expect(await code(createReport(manager, { type: "EMPLOYEE", ...range, memberId: other.memberId }, NOW))).toBe("NOT_FOUND");
    expect(await code(createReport(emp, { type: "EMPLOYEE", ...range, memberId: emp.memberId }, NOW))).toBe("FORBIDDEN");
    expect(await code(createReport(manager, { type: "COMPANY", ...range }, NOW))).toBe("FORBIDDEN");

    const subjects = await reportSubjects(manager);
    expect(subjects.members.map((m) => m.name).sort()).toEqual(["Burak Çalışan", "Mert Yönetici"]);
    expect(subjects.teams.map((t) => t.name)).toEqual(["Ürün Ekibi"]);
    expect(await reportSubjects(emp)).toEqual({ members: [], teams: [] });
  });

  it("ekip raporu üye dağılımını verir; lideri olmayan ekip için oluşturulamaz", async () => {
    await seedWork();
    const team = (await listTeams(admin))[0];
    const { id } = await createReport(manager, { type: "TEAM", ...range, teamId: team.id }, NOW);
    const r = await getReport(manager, id);
    expect(r.data.kind).toBe("team");
    expect(r.data.subject).toEqual({ label: "Ekip", name: "Ürün Ekibi" });
    expect(r.data.byMember).toEqual(
      expect.arrayContaining([
        { name: "Burak Çalışan", completedTasks: 1, openTasks: 1, workLogs: 1 },
        { name: "Mert Yönetici", completedTasks: 0, openTasks: 0, workLogs: 0 },
      ]),
    );
    expect(JSON.stringify(r.data)).not.toMatch(/Zeynep|GİZLİ/);

    const sales = await createTeam(admin, { name: "Satış" });
    expect(await code(createReport(manager, { type: "TEAM", ...range, teamId: sales.id }, NOW))).toBe("NOT_FOUND");
    // Rapor kişiseldir: ADMIN dahil başkası göremez.
    expect(await code(getReport(admin, id))).toBe("NOT_FOUND");
  });

  it("şirket raporu yalnızca ADMIN içindir ve yalnızca kendi şirketini kapsar", async () => {
    await seedWork();
    const { id } = await createReport(admin, { type: "COMPANY", ...range }, NOW);
    const r = await getReport(admin, id);
    expect(r.data.kind).toBe("company");
    expect(r.data.totals).toMatchObject({ completedTasks: 1, openTasks: 2, workLogs: 2 });
    expect(r.data.byMember.map((m) => m.name)).toEqual(expect.arrayContaining(["Burak Çalışan", "Zeynep Çalışan", "Selin Admin"]));
    expect(JSON.stringify(r.data)).not.toMatch(/Rakip|GİZLİ|ZEYNEP KAYDI|ÖZEL NOT/);
  });

  it("kişisel rapor davranışı değişmez: kendi iş kayıtları içerikleriyle gelir", async () => {
    await seedWork();
    const { id } = await createReport(emp, { type: "WEEKLY", ...range }, NOW);
    const r = await getReport(emp, id);
    expect(r.data.kind).toBe("personal");
    expect(r.data.workLogDetail).toBe(true);
    expect(r.data.workLogs.map((l) => l.title)).toEqual(["BURAK GİZLİ KAYIT"]);
    expect(r.data.totals.completedItems).toBe(1);
  });
});

describe("Türkçe arama (veritabanı yerel ayarından bağımsız)", () => {
  it("çalışan, görev, not ve iş kaydı aramaları Türkçe harflerde büyük/küçük harf duyarsızdır", async () => {
    const { listMembers } = await import("@/services/company.service");
    const { listTasks } = await import("@/services/task.service");
    const { listNotes } = await import("@/services/note.service");
    const { listWorkLogs } = await import("@/services/worklog.service");

    expect((await listMembers(admin, { q: "çalışan" })).map((m) => m.user.name).sort()).toEqual(["Burak Çalışan", "Zeynep Çalışan"]);
    expect((await listMembers(admin, { q: "ÇALIŞAN" })).length).toBe(2);
    expect((await listMembers(admin, { q: "Diğer" })).length).toBe(0); // başka şirketin üyesi bulunmaz

    await createTask(emp, taskSchema.parse({ title: "Müşteri sunumunu hazırla" }));
    expect((await listTasks(emp, { q: "MÜŞTERİ" })).map((t) => t.title)).toEqual(["Müşteri sunumunu hazırla"]);
    expect((await listTasks(emp, { q: "sunumunu" })).length).toBe(1);

    await createNote(emp, noteSchema.parse({ title: "Öğle toplantısı", content: "İstanbul ofisi" }));
    expect((await listNotes(emp, { q: "öğle" })).length).toBe(1);
    expect((await listNotes(emp, { q: "istanbul" })).length).toBe(1);

    await createWorkLog(emp, workLogSchema.parse({ title: "Şirket içi eğitim", content: "Güvenlik eğitimi verildi.", workDate: "2026-12-15" }));
    expect((await listWorkLogs(emp, { q: "şirket" })).length).toBe(1);
    expect((await listWorkLogs(emp, { q: "GÜVENLİK" })).length).toBe(1);
  });
});
