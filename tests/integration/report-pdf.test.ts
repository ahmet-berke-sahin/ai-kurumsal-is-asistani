import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db/prisma";
import { AppError } from "@/lib/errors";
import { createCompany, type Actor } from "@/services/company.service";
import { narrativeBlocks, renderReportPdf } from "@/services/pdf/report-pdf";
import { createReport, pdfFilename, reportPdf, type ReportData } from "@/services/report.service";
import { createTask } from "@/services/task.service";
import { actorFor, addMember, createUser, resetDatabase } from "../support/db";

/** Aşama 7 — rapor PDF'i: geçerli PDF, çok sayfa, sahiplik kuralı, AI yorumunun sadeleştirilmesi. */

const NOW = new Date("2026-12-16T09:00:00Z");
const range = { from: "2026-12-01", to: "2026-12-16" };

const pageCount = (pdf: Buffer) => (pdf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) ?? []).length;

async function code(promise: Promise<unknown>) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(AppError);
  return (error as AppError).code;
}

let admin: Actor;
let emp: Actor;
let other: Actor;

beforeEach(async () => {
  await resetDatabase();
  const a = await createUser("Selin Admin");
  const company = await createCompany(a.id, { name: "Nova Teknoloji A.Ş." });
  admin = await actorFor(a.id, company.id);
  emp = await addMember((await createUser("Burak Çalışan")).id, company.id, "EMPLOYEE");
  const o = await createUser("Diğer Admin");
  other = await actorFor(o.id, (await createCompany(o.id, { name: "Rakip" })).id);
});

describe("Rapor PDF'i", () => {
  it("raporun sahibi geçerli bir PDF indirir; Türkçe dosya adı ASCII'ye çevrilir", async () => {
    await createTask(emp, { title: "Ödeme ekranı şemasını güncelle", status: "TODO", priority: "HIGH", dueDate: "2026-12-10" });
    const { id } = await createReport(emp, { type: "MONTHLY", ...range }, NOW);
    await prisma.report.update({ where: { id }, data: { aiNarrative: "## Özet\n- **Gecikme** var [K1]\nİyi ilerleme." } });

    const res = await reportPdf(emp, id, NOW);
    expect(res.pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(res.pdf.subarray(-6).toString()).toContain("%%EOF");
    expect(res.pdf.length).toBeGreaterThan(5_000);
    expect(res.filename).toBe("aylik-calisma-raporu-2026-12-01.pdf");
    expect(res.title).toContain("Aylık çalışma raporu");
    // Türkçe destekli yazı tipi gömülü (standart Helvetica değil).
    expect(res.pdf.toString("latin1")).toMatch(/\/FontFile2/);
  });

  it("raporu yalnızca oluşturan kişi indirebilir (yönetici ve başka şirket dahil)", async () => {
    const { id } = await createReport(emp, { type: "WEEKLY", from: "2026-12-10", to: "2026-12-16" }, NOW);
    expect(await code(reportPdf(admin, id, NOW))).toBe("NOT_FOUND");
    expect(await code(reportPdf(other, id, NOW))).toBe("NOT_FOUND");
  });

  it("uzun içerik birden fazla sayfaya taşar", async () => {
    const task = (i: number) => ({
      id: `t${i}`,
      title: `Görev ${i} — çok uzun bir başlık; satır kaydırmanın doğru çalıştığını görmek için yeterince uzun bir metin`,
      project: "Mobil Uygulama",
      assignee: "Burak",
      priority: "MEDIUM",
      dueDate: "2026-12-20",
      completedAt: null,
      overdue: i % 3 === 0,
    });
    const data: ReportData = {
      kind: "company",
      project: null,
      subject: { label: "Şirket", name: "Nova" },
      workLogDetail: false,
      totals: { completedTasks: 0, openTasks: 80, overdueTasks: 27, workLogs: 12, meetings: 0, completedItems: 0, progress: null },
      series: [],
      byProject: [],
      byMember: Array.from({ length: 30 }, (_, i) => ({ name: `Çalışan ${i}`, completedTasks: i, openTasks: 2, workLogs: 1 })),
      statusCounts: {},
      completedTasks: [],
      openTasks: Array.from({ length: 80 }, (_, i) => task(i)),
      workLogs: [],
      meetings: [],
    };
    const pdf = await renderReportPdf({
      report: { type: "COMPANY", title: "Şirket raporu", periodStart: new Date("2026-12-01"), periodEnd: new Date("2026-12-16"), createdAt: NOW, aiNarrative: null, data },
      companyName: "Nova",
      generatedBy: "Selin",
      now: NOW,
    });
    expect(pageCount(pdf)).toBeGreaterThanOrEqual(4);
  });

  it("AI yorumundaki markdown düz paragraf ve maddelere çevrilir; kaynak referansları atılır", () => {
    expect(narrativeBlocks("## Genel durum\n\n- **3 görev** tamamlandı [K2][K5]\n1. İkinci madde\nNormal *vurgulu* metin.")).toEqual([
      { kind: "heading", text: "Genel durum" },
      { kind: "bullet", text: "3 görev tamamlandı" },
      { kind: "bullet", text: "İkinci madde" },
      { kind: "text", text: "Normal vurgulu metin." },
    ]);
  });
});

describe("PDF dosya adı", () => {
  const start = new Date("2026-12-10T21:00:00Z"); // İstanbul 11 Aralık
  it("dönem yerine başlangıç tarihi; konu adı kelime sınırında kısaltılır", () => {
    expect(pdfFilename("Haftalık çalışma raporu · 11–17 Aralık 2026", start)).toBe("haftalik-calisma-raporu-2026-12-11.pdf");
    expect(pdfFilename("Mobil Uygulama Geliştirme · Proje raporu · 11–17 Aralık 2026", start)).toBe("mobil-uygulama-gelistirme-proje-raporu-2026-12-11.pdf");
    const long = pdfFilename("Çok uzun bir şirket adı olan Örnek Teknoloji Anonim Şirketi · Şirket raporu · Aralık 2026", start);
    expect(long.length).toBeLessThanOrEqual(50 + "-2026-12-11.pdf".length);
    expect(long).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*-2026-12-11\.pdf$/);
    expect(pdfFilename("···", start)).toBe("rapor-2026-12-11.pdf");
  });
});
