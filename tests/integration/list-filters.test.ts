import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db/prisma";
import { endOfDayFromInput } from "@/lib/utils/dates";
import { taskListQuery, workLogListQuery, workLogSchema } from "@/lib/validations/work";
import { createCompany, type Actor } from "@/services/company.service";
import { listTasks, listTasksPage } from "@/services/task.service";
import { createWorkLog, listWorkLogsPage } from "@/services/worklog.service";
import { actorFor, addMember, createUser, resetDatabase } from "../support/db";

/** Aşama 7 — gelişmiş filtreler, sunucu tarafı sıralama ve sayfalama (görevler, iş kayıtları). */

const NOW = new Date("2026-12-16T09:00:00Z"); // İstanbul 16 Aralık 12:00

let admin: Actor;
let emp: Actor;
let emp2: Actor;

type Extra = { status?: "TODO" | "IN_PROGRESS" | "DONE"; priority?: "LOW" | "MEDIUM" | "HIGH" | "URGENT"; assignee?: Actor; completedAt?: Date };
function task(title: string, due: string | null, extra: Extra = {}) {
  return prisma.task.create({
    data: {
      companyId: admin.companyId,
      title,
      dueDate: due ? endOfDayFromInput(due) : null,
      status: extra.status ?? "TODO",
      priority: extra.priority ?? "MEDIUM",
      completedAt: extra.status === "DONE" ? (extra.completedAt ?? NOW) : null,
      assigneeId: (extra.assignee ?? emp).userId,
      creatorId: admin.userId,
    },
  });
}

const titles = (rows: { title: string }[]) => rows.map((r) => r.title);

beforeEach(async () => {
  await resetDatabase();
  const a = await createUser("Admin");
  const company = await createCompany(a.id, { name: "Alfa" });
  admin = await actorFor(a.id, company.id);
  emp = await addMember((await createUser("Çalışan")).id, company.id, "EMPLOYEE");
  emp2 = await addMember((await createUser("Çalışan İki")).id, company.id, "EMPLOYEE");
});

describe("Görev filtreleri", () => {
  beforeEach(async () => {
    await task("Gecikmiş", "2026-12-14");
    await task("Bugün", "2026-12-16", { priority: "URGENT" });
    await task("Beş gün sonra", "2026-12-21", { priority: "HIGH" });
    await task("On gün sonra", "2026-12-26", { priority: "LOW" });
    await task("Tarihsiz", null);
    await task("Bitmiş gecikmiş", "2026-12-10", { status: "DONE" });
  });

  it("teslim tarihi filtreleri: geciken (yalnızca açık), bugün, 7 gün, tarihsiz", async () => {
    const page = (due: "overdue" | "today" | "week" | "none") => listTasksPage(admin, { due }, NOW).then((r) => titles(r.items));
    expect(await page("overdue")).toEqual(["Gecikmiş"]);
    expect(await page("today")).toEqual(["Bugün"]);
    expect(await page("week")).toEqual(["Bugün", "Beş gün sonra"]);
    expect(await page("none")).toEqual(["Tarihsiz"]);
    // Kanban da aynı filtreyi kullanır.
    expect(titles(await listTasks(admin, { due: "overdue" }, NOW))).toEqual(["Gecikmiş"]);
  });

  it("varsayılan sıralama: açıklar teslim tarihine göre (tarihsiz sonda), tamamlananlar en son", async () => {
    expect(titles((await listTasksPage(admin, {}, NOW)).items)).toEqual(["Gecikmiş", "Bugün", "Beş gün sonra", "On gün sonra", "Tarihsiz", "Bitmiş gecikmiş"]);
  });

  it("önceliğe göre sıralama önce acil olanları getirir; tamamlananlar yine sonda", async () => {
    await task("Bitmiş acil", "2026-12-12", { status: "DONE", priority: "URGENT" });
    const order = titles((await listTasksPage(admin, { sort: "priority" }, NOW)).items);
    expect(order.slice(0, 2)).toEqual(["Bugün", "Beş gün sonra"]);
    expect(order.slice(-2).sort()).toEqual(["Bitmiş acil", "Bitmiş gecikmiş"]);
    expect(order.at(-3)).toBe("On gün sonra");
  });

  it("filtreler birleşir; çalışan yalnızca görebildiği görevleri görür", async () => {
    await task("Başkasının gecikmişi", "2026-12-13", { assignee: emp2 });
    expect(titles((await listTasksPage(admin, { due: "overdue", assigneeId: emp2.userId }, NOW)).items)).toEqual(["Başkasının gecikmişi"]);
    expect(titles((await listTasksPage(emp, { due: "overdue" }, NOW)).items)).toEqual(["Gecikmiş"]);
    expect(titles((await listTasksPage(emp2, { scope: "mine" }, NOW)).items)).toEqual(["Başkasının gecikmişi"]);
  });
});

describe("Görev sayfalama", () => {
  it("sayfalar çakışmaz, toplam doğrudur; aralık dışı sayfa son sayfaya çekilir", async () => {
    for (let i = 1; i <= 7; i++) await task(`Görev ${i}`, `2026-12-${String(16 + i).padStart(2, "0")}`);
    const p1 = await listTasksPage(admin, { page: 1 }, NOW, 3);
    const p3 = await listTasksPage(admin, { page: 3 }, NOW, 3);
    expect(p1).toMatchObject({ total: 7, page: 1, pageCount: 3, pageSize: 3 });
    expect(titles(p1.items)).toEqual(["Görev 1", "Görev 2", "Görev 3"]);
    expect(titles(p3.items)).toEqual(["Görev 7"]);
    const beyond = await listTasksPage(admin, { page: 99 }, NOW, 3);
    expect(beyond.page).toBe(3);
    expect(titles(beyond.items)).toEqual(["Görev 7"]);
  });

  it("sonuç yoksa tek boş sayfa döner", async () => {
    expect(await listTasksPage(admin, { q: "yok" }, NOW)).toMatchObject({ items: [], total: 0, page: 1, pageCount: 1 });
  });

  it("sorgu şeması: varsayılanlar ve geçersiz değerler", () => {
    expect(taskListQuery.parse({})).toMatchObject({ scope: "all", sort: "due", page: 1 });
    expect(taskListQuery.parse({ page: "4", due: "week", sort: "priority" })).toMatchObject({ page: 4, due: "week", sort: "priority" });
    for (const bad of [{ page: "0" }, { page: "abc" }, { due: "yarın" }, { sort: "title" }]) expect(taskListQuery.safeParse(bad).success).toBe(false);
  });
});

describe("İş kaydı filtreleri ve sayfalama", () => {
  it("kategoriye göre filtreler, yeniden eskiye sıralar ve sayfalar; başkasının kayıtları hiç görünmez", async () => {
    for (let d = 1; d <= 5; d++) {
      await createWorkLog(emp, workLogSchema.parse({ title: `Kayıt ${d}`, content: "İçerik", workDate: `2026-12-0${d}`, category: d % 2 ? "Geliştirme" : "Toplantı" }));
    }
    await createWorkLog(emp2, workLogSchema.parse({ title: "Başkası", content: "İçerik", workDate: "2026-12-05", category: "Geliştirme" }));

    const dev = await listWorkLogsPage(emp, { category: "Geliştirme" });
    expect(titles(dev.items)).toEqual(["Kayıt 5", "Kayıt 3", "Kayıt 1"]);

    const p2 = await listWorkLogsPage(emp, { page: 2 }, 2);
    expect(p2).toMatchObject({ total: 5, page: 2, pageCount: 3 });
    expect(titles(p2.items)).toEqual(["Kayıt 3", "Kayıt 2"]);

    expect(workLogListQuery.parse({ page: "2", category: " Toplantı " })).toMatchObject({ page: 2, category: "Toplantı" });
  });
});
