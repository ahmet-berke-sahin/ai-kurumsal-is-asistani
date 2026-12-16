import "server-only";
import path from "node:path";
import PDFDocument from "pdfkit";
import { appConfig } from "@/config/app.config";
import { fmt } from "@/lib/format";
import { PRIORITY_LABELS, TASK_STATUS_LABELS } from "@/lib/labels";
import { REPORT_TYPE_LABELS, type ReportTypeKey } from "@/lib/validations/report";
import type { ReportData } from "@/services/report.service";

/**
 * Rapor PDF'i (sunucuda, pdfkit ile).
 *
 * Standart PDF yazı tipleri Türkçe harfleri (ş, ğ, ı, İ) içermediği için Geist TTF dosyaları gömülür
 * (assets/fonts, SIL OFL 1.1). İçerik, rapor sayfasıyla aynı kurallara uyar:
 *  - Gerçek veriler ve AI yorumu ayrı bölümlerdedir; AI yorumu açıkça etiketlenir.
 *  - Başkalarının iş kayıtları (workLogDetail = false) yalnızca adet olarak yer alır.
 */

const FONT_DIR = path.join(process.cwd(), "assets", "fonts");
const REGULAR = path.join(FONT_DIR, "Geist-Regular.ttf");
const SEMIBOLD = path.join(FONT_DIR, "Geist-SemiBold.ttf");

const C = {
  ink: "#0f1b33",
  text: "#1f2430",
  muted: "#6b7280",
  border: "#e5e7eb",
  soft: "#f4f5f8",
  accent: appConfig.brandColors.accent,
  danger: "#dc2626",
};

export type ReportPdfInput = {
  report: {
    type: string;
    title: string;
    periodStart: Date;
    periodEnd: Date;
    createdAt: Date;
    aiNarrative: string | null;
    data: ReportData;
  };
  companyName: string;
  generatedBy: string;
  now?: Date;
};

type Doc = InstanceType<typeof PDFDocument>;

/** Basit markdown → paragraf/madde blokları (başlık, kalın, kaynak referansları sadeleştirilir). */
export function narrativeBlocks(markdown: string): { kind: "heading" | "bullet" | "text"; text: string }[] {
  const clean = (s: string) =>
    s
      .replace(/\*\*(.+?)\*\*/g, "$1")
      .replace(/__(.+?)__/g, "$1")
      .replace(/(^|\s)\*(\S.*?)\*(?=\s|$)/g, "$1$2")
      .replace(/`([^`]+)`/g, "$1")
      .replace(/\[(K\d+)\]/g, "")
      .replace(/\s{2,}/g, " ")
      .trim();
  const blocks: { kind: "heading" | "bullet" | "text"; text: string }[] = [];
  for (const raw of markdown.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const h = line.match(/^#{1,6}\s+(.*)$/);
    const b = line.match(/^(?:[-*•]|\d+[.)])\s+(.*)$/);
    if (h) blocks.push({ kind: "heading", text: clean(h[1]) });
    else if (b) blocks.push({ kind: "bullet", text: clean(b[1]) });
    else blocks.push({ kind: "text", text: clean(line) });
  }
  return blocks.filter((x) => x.text);
}

export async function renderReportPdf({ report, companyName, generatedBy, now = new Date() }: ReportPdfInput): Promise<Buffer> {
  const d = report.data;
  const type = report.type as ReportTypeKey;
  const typeLabel = REPORT_TYPE_LABELS[type] ?? type;
  const workLogDetail = d.workLogDetail !== false;
  const showCompleted = type !== "PENDING_TASKS";
  const showOpen = type !== "COMPLETED_WORK";
  const showAssignee = Boolean(d.project) || d.kind === "team" || d.kind === "company";

  const doc: Doc = new PDFDocument({
    size: "A4",
    margins: { top: 56, bottom: 60, left: 50, right: 50 },
    bufferPages: true,
    font: REGULAR,
    lang: "tr-TR",
    displayTitle: true,
    info: { Title: report.title, Author: generatedBy, Creator: appConfig.name, Subject: typeLabel, CreationDate: now },
  });
  doc.registerFont("R", REGULAR);
  doc.registerFont("B", SEMIBOLD);

  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  const left = doc.page.margins.left;
  const width = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const bottom = () => doc.page.height - doc.page.margins.bottom;
  const ensure = (h: number) => {
    if (doc.y + h > bottom()) doc.addPage();
  };

  // ---- Başlık --------------------------------------------------------------
  doc.font("B").fontSize(9).fillColor(C.accent).text(`${appConfig.name}  ·  ${companyName}`.toLocaleUpperCase("tr-TR"), left, doc.y, { characterSpacing: 0.6 });
  doc.moveDown(0.6);
  doc.font("R").fontSize(10).fillColor(C.muted).text(typeLabel);
  doc.font("B").fontSize(18).fillColor(C.ink).text(report.title, { width });
  doc.moveDown(0.3);
  if (d.subject) {
    doc.font("R").fontSize(10).fillColor(C.muted).text(`${d.subject.label}: `, { continued: true }).fillColor(C.text).font("B").text(d.subject.name);
  }
  doc
    .font("R")
    .fontSize(9.5)
    .fillColor(C.muted)
    .text(
      `Dönem: ${fmt.dateOnly(report.periodStart)} – ${fmt.dateOnly(report.periodEnd)}   ·   Oluşturuldu: ${fmt.dateTime(report.createdAt)}   ·   Hazırlayan: ${generatedBy}`,
      { width },
    );
  doc.moveDown(0.8);
  doc.moveTo(left, doc.y).lineTo(left + width, doc.y).lineWidth(0.8).strokeColor(C.border).stroke();
  doc.moveDown(1);

  // ---- AI yorumu -------------------------------------------------------------
  if (report.aiNarrative) {
    const blocks = narrativeBlocks(report.aiNarrative);
    sectionTitle("Yapay zekâ yorumu");
    doc.font("R").fontSize(8.5).fillColor(C.muted).text("Yapay zekâ tarafından yazıldı; öneri niteliğindedir. Gerçek veriler aşağıdadır.", { width });
    doc.moveDown(0.5);
    const x = left + 12;
    const w = width - 12;
    const startY = doc.y;
    const pagesBefore = doc.bufferedPageRange().count;
    for (const b of blocks) {
      if (b.kind === "heading") {
        doc.font("B").fontSize(10.5);
        ensure(doc.heightOfString(b.text, { width: w }) + 6);
        doc.fillColor(C.ink).text(b.text, x, doc.y, { width: w });
        doc.moveDown(0.2);
      } else if (b.kind === "bullet") {
        doc.font("R").fontSize(10);
        ensure(doc.heightOfString(b.text, { width: w - 12 }) + 4);
        const y = doc.y;
        doc.fillColor(C.accent).text("•", x, y, { width: 10 });
        doc.fillColor(C.text).text(b.text, x + 12, y, { width: w - 12, lineGap: 1.5 });
        doc.moveDown(0.2);
      } else {
        doc.font("R").fontSize(10);
        ensure(doc.heightOfString(b.text, { width: w }) + 4);
        doc.fillColor(C.text).text(b.text, x, doc.y, { width: w, lineGap: 1.5 });
        doc.moveDown(0.4);
      }
    }
    // Sol kenarda vurgu çizgisi (bölüm tek sayfaya sığdıysa; sayfa taşarsa çizgi bölünmesin diye çizilmez).
    if (doc.bufferedPageRange().count === pagesBefore) {
      doc.moveTo(left + 2, startY).lineTo(left + 2, doc.y - 4).lineWidth(2).strokeColor(C.accent).stroke();
    }
    doc.x = left;
    doc.moveDown(0.8);
  }

  // ---- Gerçek veriler ---------------------------------------------------------
  sectionTitle("Gerçek veriler");
  doc.font("R").fontSize(8.5).fillColor(C.muted).text("Rapor oluşturulduğu andaki kayıtlardan hesaplandı.", { width });
  doc.moveDown(0.6);

  const kpis: [string, number, boolean][] = [
    ["Tamamlanan görev", d.totals.completedTasks, false],
    ["Açık görev", d.totals.openTasks, false],
    ["Geciken görev", d.totals.overdueTasks, d.totals.overdueTasks > 0],
    ["İş kaydı", d.totals.workLogs, false],
    ["Toplantı", d.totals.meetings, false],
  ];
  ensure(58);
  const gap = 8;
  const boxW = (width - gap * (kpis.length - 1)) / kpis.length;
  const boxY = doc.y;
  kpis.forEach(([label, value, danger], i) => {
    const x = left + i * (boxW + gap);
    doc.roundedRect(x, boxY, boxW, 52, 6).fillAndStroke(C.soft, C.border);
    doc.font("B").fontSize(17).fillColor(danger ? C.danger : C.ink).text(String(value), x + 10, boxY + 9, { width: boxW - 20, lineBreak: false });
    doc.font("R").fontSize(8).fillColor(C.muted).text(label, x + 10, boxY + 33, { width: boxW - 20, lineBreak: false, ellipsis: true });
  });
  doc.x = left;
  doc.y = boxY + 52 + 16;

  if (d.project && d.totals.progress !== null) {
    ensure(48);
    doc.font("B").fontSize(10).fillColor(C.ink).text(`Proje ilerlemesi · %${d.totals.progress}`, left, doc.y);
    const barY = doc.y + 4;
    doc.roundedRect(left, barY, width, 7, 3.5).fill(C.border);
    if (d.totals.progress > 0) doc.roundedRect(left, barY, Math.max(7, (width * d.totals.progress) / 100), 7, 3.5).fill(C.accent);
    doc.y = barY + 14;
    const statuses = Object.entries(d.statusCounts)
      .map(([s, n]) => `${TASK_STATUS_LABELS[s as keyof typeof TASK_STATUS_LABELS] ?? s}: ${n}`)
      .join("   ·   ");
    if (statuses) doc.font("R").fontSize(8.5).fillColor(C.muted).text(statuses, left, doc.y, { width });
    doc.moveDown(1);
  }

  if (d.series.length > 1) {
    const active = d.series.filter((s) => s.completedTasks > 0 || s.workLogs > 0);
    table(
      "Günlere göre dağılım",
      ["Gün", "Tamamlanan görev", "İş kaydı"],
      (active.length ? active : d.series).map((s) => [s.label, s.completedTasks, s.workLogs]),
      [0.5, 0.25, 0.25],
      active.length < d.series.length ? "Etkinlik olmayan günler gösterilmedi." : undefined,
    );
  }
  if (d.byProject.length > 0) {
    table("Projelere göre", ["Proje", "Tamamlanan görev", "İş kaydı"], d.byProject.map((p) => [p.name, p.completedTasks, p.workLogs]), [0.5, 0.25, 0.25]);
  }
  if (d.byMember.length > 0) {
    const withLogs = d.byMember.some((m) => m.workLogs !== undefined);
    table(
      "Çalışanlara göre",
      withLogs ? ["Çalışan", "Tamamlanan", "Açık", "İş kaydı"] : ["Çalışan", "Tamamlanan", "Açık"],
      d.byMember.map((m) => (withLogs ? [m.name, m.completedTasks, m.openTasks, m.workLogs ?? 0] : [m.name, m.completedTasks, m.openTasks])),
      withLogs ? [0.46, 0.18, 0.18, 0.18] : [0.52, 0.24, 0.24],
    );
  }

  if (showCompleted) {
    list(
      `Tamamlanan görevler (${d.completedTasks.length})`,
      "Bu dönemde tamamlanan görev yok.",
      d.completedTasks.map((t) => ({
        title: t.title,
        right: PRIORITY_LABELS[t.priority as keyof typeof PRIORITY_LABELS] ?? t.priority,
        meta: [t.project, showAssignee ? t.assignee : null, t.completedAt && `Tamamlandı: ${fmt.dateOnlyShort(t.completedAt)}`],
      })),
    );
  }
  if (showOpen) {
    list(
      `Açık görevler (${d.openTasks.length})`,
      "Açık görev yok.",
      d.openTasks.map((t) => ({
        title: t.title,
        right: PRIORITY_LABELS[t.priority as keyof typeof PRIORITY_LABELS] ?? t.priority,
        danger: t.overdue,
        meta: [t.project, showAssignee ? t.assignee : null, t.dueDate && `${t.overdue ? "Gecikti" : "Teslim"}: ${fmt.dateOnlyShort(t.dueDate)}`],
      })),
    );
  }
  if (type !== "PENDING_TASKS") {
    if (workLogDetail) {
      list(
        `İş kayıtlarım (${d.workLogs.length})`,
        "Bu dönemde iş kaydınız yok.",
        d.workLogs.map((l) => ({
          title: l.title,
          meta: [fmt.dateOnly(l.date), l.project, l.completedItems.length > 0 && `${l.completedItems.length} tamamlanan madde`],
        })),
      );
    } else {
      sectionTitle(`İş kayıtları: ${d.totals.workLogs}`);
      doc.font("R").fontSize(9).fillColor(C.muted).text("Başkalarının iş kayıtları bu raporda yalnızca adet olarak sayılır; başlık ve içerikleri sahibine özeldir.", { width });
      doc.moveDown(1);
    }
  }
  if (d.meetings.length > 0) {
    list(
      `Toplantılar (${d.meetings.length})`,
      "",
      d.meetings.map((m) => ({ title: m.title, meta: [fmt.dateTime(m.startsAt), m.decisions.length > 0 && `${m.decisions.length} karar`] })),
    );
  }

  // ---- Alt bilgi ve sayfa numaraları -----------------------------------------
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    const oldBottom = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    const y = doc.page.height - 38;
    doc.moveTo(left, y - 8).lineTo(left + width, y - 8).lineWidth(0.5).strokeColor(C.border).stroke();
    doc.font("R").fontSize(7.5).fillColor(C.muted);
    doc.text(`${companyName} · ${fmt.dateTime(now)} tarihinde dışa aktarıldı`, left, y, { width: width * 0.75, lineBreak: false, ellipsis: true });
    doc.text(`Sayfa ${i - range.start + 1} / ${range.count}`, left, y, { width, align: "right", lineBreak: false });
    doc.page.margins.bottom = oldBottom;
  }

  doc.end();
  return done;

  // ---- Yardımcılar (hoisted) ------------------------------------------------------
  function sectionTitle(text: string) {
    ensure(40);
    doc.x = left;
    doc.font("B").fontSize(12).fillColor(C.ink).text(text, left, doc.y, { width });
    doc.moveDown(0.25);
  }

  function table(title: string, head: string[], rows: (string | number)[][], ratios: number[], note?: string) {
    sectionTitle(title);
    const cols = ratios.map((r) => r * width);
    const pad = 6;
    const drawHead = () => {
      const y = doc.y;
      doc.rect(left, y, width, 20).fill(C.soft);
      doc.font("B").fontSize(8.5).fillColor(C.muted);
      let x = left;
      head.forEach((h, i) => {
        doc.text(h, x + pad, y + 6, { width: cols[i] - pad * 2, align: i === 0 ? "left" : "right", lineBreak: false });
        x += cols[i];
      });
      doc.y = y + 20;
    };
    ensure(44);
    drawHead();
    for (const row of rows) {
      doc.font("R").fontSize(9.5);
      const h = Math.max(20, doc.heightOfString(String(row[0]), { width: cols[0] - pad * 2 }) + 10);
      if (doc.y + h > bottom()) {
        doc.addPage();
        drawHead();
      }
      const y = doc.y;
      let x = left;
      row.forEach((cell, i) => {
        doc.fillColor(C.text).text(String(cell), x + pad, y + 5, { width: cols[i] - pad * 2, align: i === 0 ? "left" : "right" });
        x += cols[i];
      });
      doc.moveTo(left, y + h).lineTo(left + width, y + h).lineWidth(0.5).strokeColor(C.border).stroke();
      doc.y = y + h;
    }
    doc.x = left;
    if (note) {
      doc.moveDown(0.3);
      doc.font("R").fontSize(8).fillColor(C.muted).text(note, left, doc.y, { width });
    }
    doc.moveDown(1.2);
  }

  function list(title: string, empty: string, items: { title: string; meta: (string | null | false | undefined)[]; right?: string; danger?: boolean }[]) {
    sectionTitle(title);
    if (items.length === 0) {
      if (empty) doc.font("R").fontSize(9.5).fillColor(C.muted).text(empty, left, doc.y, { width });
      doc.moveDown(1);
      return;
    }
    const rightW = 70;
    for (const it of items) {
      const meta = it.meta.filter(Boolean).join(" · ") || "—";
      doc.font("B").fontSize(10);
      const th = doc.heightOfString(it.title, { width: width - rightW - 8 });
      doc.font("R").fontSize(8.5);
      const mh = doc.heightOfString(meta, { width: width - rightW - 8 });
      const h = th + mh + 12;
      ensure(h);
      const y = doc.y + 5;
      doc.font("B").fontSize(10).fillColor(C.text).text(it.title, left, y, { width: width - rightW - 8 });
      doc.font("R").fontSize(8.5).fillColor(it.danger ? C.danger : C.muted).text(meta, left, y + th + 1, { width: width - rightW - 8 });
      if (it.right) doc.font("R").fontSize(8.5).fillColor(C.muted).text(it.right, left + width - rightW, y + 1, { width: rightW, align: "right", lineBreak: false });
      doc.moveTo(left, y + h - 5).lineTo(left + width, y + h - 5).lineWidth(0.5).strokeColor(C.border).stroke();
      doc.x = left;
      doc.y = y + h - 5;
    }
    doc.moveDown(1.2);
  }
}
