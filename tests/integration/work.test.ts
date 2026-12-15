import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db/prisma";
import { meetingSchema, noteSchema, projectSchema, taskSchema, workLogSchema } from "@/lib/validations/work";
import { createCompany, type Actor } from "@/services/company.service";
import { addMeetingNote, createMeeting, deleteMeetingNote, getMeeting, listMeetings, updateMeeting } from "@/services/meeting.service";
import { createNote, deleteNote, listNotes, updateNote } from "@/services/note.service";
import { addProjectMembers, createProject, getProject, listProjects, removeProjectMember } from "@/services/project.service";
import { createTask, deleteTask, getTask, listTasks, updateTask } from "@/services/task.service";
import { createWorkLog, getWorkLog, listWorkLogs } from "@/services/worklog.service";
import { actorFor, addMember, createUser, resetDatabase } from "../support/db";

/**
 * Aşama 3 — İş yönetimi servisleri.
 * Odak: erişim kuralları (kim neyi görür / değiştirir) ve şirketler arası izolasyon.
 */

const project = (name: string, extra: Record<string, unknown> = {}) => projectSchema.parse({ name, status: "ACTIVE", ...extra });
const task = (title: string, extra: Record<string, unknown> = {}) => taskSchema.parse({ title, ...extra });

describe("İş yönetimi servisleri", () => {
  let admin: Actor;
  let manager: Actor;
  let emp: Actor;
  let emp2: Actor;
  let outsider: Actor; // başka şirketin yöneticisi

  async function expectCode(p: Promise<unknown>, code: string) {
    await expect(p).rejects.toMatchObject({ code });
  }

  beforeEach(async () => {
    await resetDatabase();
    const [a, m, e, e2, o] = await Promise.all([
      createUser("Admin"),
      createUser("Yönetici"),
      createUser("Çalışan"),
      createUser("Çalışan İki"),
      createUser("Dış Kişi"),
    ]);
    const company = await createCompany(a.id, { name: "Alfa" });
    admin = await actorFor(a.id, company.id);
    manager = await addMember(m.id, company.id, "MANAGER");
    emp = await addMember(e.id, company.id, "EMPLOYEE");
    emp2 = await addMember(e2.id, company.id, "EMPLOYEE");
    const other = await createCompany(o.id, { name: "Beta" });
    outsider = await actorFor(o.id, other.id);
  });

  describe("Projeler", () => {
    it("çalışan proje oluşturamaz; yönetici oluşturunca sahibi olur", async () => {
      await expectCode(createProject(emp, project("X projesi")), "FORBIDDEN");
      const p = await createProject(manager, project("Mobil"));
      const detail = await getProject(manager, p.id);
      expect(detail.canManage).toBe(true);
      expect(detail.members.map((x) => x.user.id)).toContain(manager.userId);
    });

    it("projeyi yalnızca üyeler ve ADMIN görür; başka şirket hiç göremez", async () => {
      const p = await createProject(manager, project("Gizli proje"));
      expect((await listProjects(emp)).map((x) => x.id)).not.toContain(p.id);
      await expectCode(getProject(emp, p.id), "NOT_FOUND");
      expect((await listProjects(admin)).map((x) => x.id)).toContain(p.id);
      await expectCode(getProject(outsider, p.id), "NOT_FOUND");

      await addProjectMembers(manager, p.id, [emp.userId]);
      expect((await listProjects(emp)).map((x) => x.id)).toContain(p.id);
      expect((await getProject(emp, p.id)).canManage).toBe(false);
    });

    it("başka şirketin kullanıcısı üye olarak eklenemez, sahibi çıkarılamaz", async () => {
      const p = await createProject(manager, project("P projesi"));
      await expectCode(addProjectMembers(manager, p.id, [outsider.userId]), "VALIDATION_ERROR");
      await expectCode(removeProjectMember(manager, p.id, manager.userId), "CONFLICT");
    });
  });

  describe("Görevler", () => {
    it("çalışan yalnızca kendine görev atayabilir; yönetici başkasına atayabilir ve bildirim gider", async () => {
      await expectCode(createTask(emp, task("A görevi", { assigneeId: emp2.userId })), "FORBIDDEN");
      const own = await createTask(emp, task("Kendi görevim"));
      expect(own.assignee?.id).toBe(emp.userId);

      const t = await createTask(manager, task("Atanan", { assigneeId: emp.userId }));
      expect(t.assignee?.id).toBe(emp.userId);
      const n = await prisma.notification.findFirst({ where: { userId: emp.userId, type: "TASK_ASSIGNED" } });
      expect(n?.link).toBe(`/gorevler?gorev=${t.id}`);
    });

    it("başka şirketin kullanıcısına görev atanamaz", async () => {
      await expectCode(createTask(manager, task("X görevi", { assigneeId: outsider.userId })), "VALIDATION_ERROR");
    });

    it("ilgisiz çalışan görevi göremez ve değiştiremez", async () => {
      const t = await createTask(emp, task("Özel iş"));
      await expectCode(getTask(emp2, t.id), "NOT_FOUND");
      await expectCode(updateTask(emp2, t.id, { status: "DONE" }), "NOT_FOUND");
      await expectCode(getTask(outsider, t.id), "NOT_FOUND");
      expect((await listTasks(emp2, { scope: "all" })).map((x) => x.id)).not.toContain(t.id);
    });

    it("ekip lideri ekibindeki kişilerin görevlerini görür, lider olmayan yönetici görmez", async () => {
      const t = await createTask(emp, task("Ekip işi"));
      expect((await listTasks(manager, { scope: "all" })).map((x) => x.id)).not.toContain(t.id);

      const team = await prisma.team.create({ data: { companyId: admin.companyId, name: "Mobil" } });
      await prisma.teamMember.createMany({
        data: [
          { teamId: team.id, memberId: manager.memberId, isLead: true },
          { teamId: team.id, memberId: emp.memberId },
        ],
      });
      expect((await listTasks(manager, { scope: "all" })).map((x) => x.id)).toContain(t.id);
      expect((await getTask(manager, t.id)).id).toBe(t.id);
    });

    it("projede görev yalnızca proje görünürse oluşturulabilir", async () => {
      const p = await createProject(manager, project("P projesi"));
      await expectCode(createTask(emp, task("X görevi", { projectId: p.id })), "NOT_FOUND");
      await addProjectMembers(manager, p.id, [emp.userId]);
      const t = await createTask(emp, task("X görevi", { projectId: p.id }));
      // Proje üyeleri projedeki görevleri görür.
      expect((await getTask(manager, t.id)).project?.id).toBe(p.id);
    });

    it("durum DONE olunca completedAt dolar, geri alınınca temizlenir; değişiklik geçmişe yazılır", async () => {
      const t = await createTask(emp, task("İş"));
      const done = await updateTask(emp, t.id, { status: "DONE" });
      expect(done.completedAt).not.toBeNull();
      const back = await updateTask(emp, t.id, { status: "TODO" });
      expect(back.completedAt).toBeNull();
      const logs = await prisma.activityLog.findMany({ where: { entityId: t.id, action: "updated" } });
      expect(logs).toHaveLength(2);
    });

    it("görevi atanan kişi değil, oluşturan siler", async () => {
      const t = await createTask(manager, task("Sil", { assigneeId: emp.userId }));
      await expectCode(deleteTask(emp, t.id), "FORBIDDEN");
      await deleteTask(manager, t.id);
      await expectCode(getTask(manager, t.id), "NOT_FOUND");
    });
  });

  describe("İş kayıtları", () => {
    it("iş kayıtları yalnızca sahibine görünür (ADMIN dahil)", async () => {
      const log = await createWorkLog(emp, workLogSchema.parse({ title: "Gün", content: "Bugün çalıştım.", workDate: "2026-12-15" }));
      expect(await listWorkLogs(emp)).toHaveLength(1);
      expect(await listWorkLogs(admin)).toHaveLength(0);
      await expectCode(getWorkLog(admin, log.id), "NOT_FOUND");
      await expectCode(getWorkLog(outsider, log.id), "NOT_FOUND");
    });

    it("başkasının iş kaydına görev bağlanamaz", async () => {
      const log = await createWorkLog(emp, workLogSchema.parse({ title: "Gün", content: "Kısa kayıt", workDate: "2026-12-15" }));
      await expectCode(createTask(emp2, task("X görevi", { workLogId: log.id })), "NOT_FOUND");
      const t = await createTask(emp, task("X görevi", { workLogId: log.id }));
      expect(t.workLog?.id).toBe(log.id);
    });
  });

  describe("Toplantılar", () => {
    const NOW = new Date("2026-12-15T11:00:00Z");
    const meeting = (title: string, participantIds: string[], startsAt = "2026-12-20T10:00") =>
      meetingSchema.parse({ title, startsAt, endsAt: startsAt.replace("10:00", "11:00"), participantIds });

    it("saat İstanbul'a göre kaydedilir; katılımcı olmayan göremez", async () => {
      const m = await createMeeting(manager, meeting("Planlama", [emp.userId]));
      const stored = await prisma.meeting.findUniqueOrThrow({ where: { id: m.id } });
      expect(stored.startsAt.toISOString()).toBe("2026-12-20T07:00:00.000Z");
      expect((await listMeetings(emp, { when: "upcoming" }, NOW)).map((x) => x.id)).toEqual([m.id]);
      // Regresyon: tarih filtresindeki OR görünürlük koşulunu ezmemeli.
      expect(await listMeetings(emp2, { when: "upcoming" }, NOW)).toHaveLength(0);
      expect(await listMeetings(emp2, { when: "past" }, NOW)).toHaveLength(0);
      await expectCode(getMeeting(emp2, m.id), "NOT_FOUND");
      await expectCode(getMeeting(outsider, m.id), "NOT_FOUND");
      expect((await listMeetings(admin, { when: "upcoming" }, NOW)).map((x) => x.id)).toContain(m.id);
    });

    it("düzenleyen her zaman katılımcıdır; kararları yalnızca düzenleyen değiştirir", async () => {
      const m = await createMeeting(manager, meeting("Demo", []));
      await updateMeeting(manager, m.id, { participantIds: [emp.userId] });
      const detail = await getMeeting(manager, m.id);
      expect(detail.participants.map((p) => p.id).sort()).toEqual([manager.userId, emp.userId].sort());
      await expectCode(updateMeeting(emp, m.id, { decisions: ["x"] }), "FORBIDDEN");
    });

    it("katılımcı not ekler; başkasının notunu silemez", async () => {
      const m = await createMeeting(manager, meeting("Demo", [emp.userId, emp2.userId]));
      const note = await addMeetingNote(emp, m.id, "Benim notum");
      await expectCode(deleteMeetingNote(emp2, m.id, note.id), "FORBIDDEN");
      await deleteMeetingNote(emp, m.id, note.id);
      expect((await getMeeting(manager, m.id)).notes).toHaveLength(0);
    });
  });

  describe("Notlar", () => {
    it("özel notlar yöneticiye ve ADMIN'e görünmez; şirket notları herkese görünür", async () => {
      const priv = await createNote(emp, noteSchema.parse({ title: "Özel", content: "gizli" }));
      const pub = await createNote(emp, noteSchema.parse({ title: "Paylaşılan", content: "herkes", visibility: "COMPANY" }));
      expect(priv.visibility).toBe("PRIVATE"); // varsayılan özel

      for (const viewer of [admin, manager, emp2]) {
        const ids = (await listNotes(viewer)).map((n) => n.id);
        expect(ids).toContain(pub.id);
        expect(ids).not.toContain(priv.id);
      }
      expect(await listNotes(outsider)).toHaveLength(0);
      expect((await listNotes(emp, { scope: "mine" })).map((n) => n.id).sort()).toEqual([priv.id, pub.id].sort());
    });

    it("notu yalnızca yazarı düzenler/siler; başkasının özel notu 'bulunamadı' döner", async () => {
      const priv = await createNote(emp, noteSchema.parse({ title: "Özel", content: "İçerik" }));
      const pub = await createNote(emp, noteSchema.parse({ title: "Ortak", content: "İçerik", visibility: "COMPANY" }));
      await expectCode(updateNote(admin, priv.id, { title: "değişti" }), "NOT_FOUND");
      await expectCode(deleteNote(admin, priv.id), "NOT_FOUND");
      await expectCode(updateNote(emp2, pub.id, { title: "değişti" }), "FORBIDDEN");
      await updateNote(emp, pub.id, { title: "Yeni" });
      await deleteNote(emp, priv.id);
      expect((await listNotes(emp)).map((n) => n.title)).toEqual(["Yeni"]);
    });
  });
});
