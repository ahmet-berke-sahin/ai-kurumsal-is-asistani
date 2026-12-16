import { z } from "zod";

/**
 * Yapay zekâ çıktılarının doğrulama şemaları.
 *
 * Model çıktısı güvenilmez girdi olarak ele alınır: tipler zorlanır, uzunluklar kırpılır,
 * bilinmeyen değerler null'a düşer. Model bir alanı hiç döndürmese de (eksik anahtar) çıktı reddedilmez:
 * her alan `.optional()` ile başlar, dönüştürme undefined için de çalışır. Şemaya uymayan çıktı veritabanına yazılmaz.
 * Bu dosya istemcide de kullanılır (önizleme ve onay formları).
 */

export const AI_PRIORITIES = ["LOW", "MEDIUM", "HIGH", "URGENT"] as const;

/** Kısa metin: kırpılır, boşsa null. */
const str = (max: number) =>
  z
    .unknown()
    .optional()
    .transform((v) => (typeof v === "string" ? v.trim().slice(0, max) : ""))
    .transform((v) => v || null);

/** Zorunlu metin dizisi: metin olmayanlar atılır, kırpılır, en fazla `count` öğe. */
const strList = (max: number, count: number) =>
  z
    .unknown()
    .optional()
    .transform((v) => (Array.isArray(v) ? v : []))
    .transform((a) =>
      a
        .filter((x): x is string => typeof x === "string")
        .map((x) => x.trim().slice(0, max))
        .filter(Boolean)
        .slice(0, count),
    );

const priority = z
  .unknown()
  .optional()
  .transform((v) => (typeof v === "string" ? v.trim().toUpperCase() : null))
  .transform((v) => ((AI_PRIORITIES as readonly string[]).includes(v ?? "") ? (v as (typeof AI_PRIORITIES)[number]) : null));

const isoDate = z
  .unknown()
  .optional()
  .transform((v) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v.trim()) && !Number.isNaN(Date.parse(v.trim())) ? v.trim() : null));

/** Nesne dizisi: geçersiz öğeler atılır. */
const objList = <T extends z.ZodType>(item: T, count: number) =>
  z
    .unknown()
    .optional()
    .transform((v) => (Array.isArray(v) ? v : []))
    .transform((a) =>
      a
        .map((x) => item.safeParse(x))
        .filter((r) => r.success)
        .map((r) => r.data as z.output<T>)
        .slice(0, count),
    );

const suggestedTask = z.object({ title: str(200), priority, dueDate: isoDate }).refine((t) => t.title !== null);

/** WORK ANALYZER çıktısı. */
export const workAnalysisSchema = z.object({
  title: str(200),
  description: str(1000),
  projectName: str(200),
  category: str(60),
  priority,
  completedItems: strList(300, 20),
  pendingItems: strList(300, 20),
  suggestedTasks: objList(suggestedTask, 10),
  dates: objList(z.object({ date: isoDate, label: str(200) }).refine((d) => d.date !== null && d.label !== null), 10),
  meetings: objList(z.object({ title: str(200), date: isoDate, participants: strList(100, 20) }).refine((m) => m.title !== null), 5),
});
export type WorkAnalysis = z.output<typeof workAnalysisSchema>;

export const workAnalysisRequest = z.object({
  text: z.string().trim().min(20, "Analiz için en az 20 karakterlik bir metin yazın.").max(10000, "Metin en fazla 10.000 karakter olabilir."),
  workDate: z.iso.date().optional(),
});

/** Kullanıcının onayladığı görev önerisi (iş kaydıyla birlikte oluşturulur). */
export const approvedTaskSchema = z.object({
  title: z.string().trim().min(2, "Görev başlığı en az 2 karakter olmalı.").max(200),
  priority: z.enum(AI_PRIORITIES).default("MEDIUM"),
  dueDate: z.iso.date().nullable().optional(),
});
export type ApprovedTask = z.infer<typeof approvedTaskSchema>;

/** İş kaydına eklenen AI onay bilgisi: analiz anlık görüntüsü + onaylanan görevler. */
export const workLogAiSchema = z
  .object({
    analysis: workAnalysisSchema,
    provider: z.string().max(40),
    model: z.string().max(80),
    tasks: z.array(approvedTaskSchema).max(10).default([]),
  })
  .optional();

/** MEETING SUMMARY çıktısı. */
export const meetingSummarySchema = z.object({
  summary: str(2000).refine((s) => s !== null, "Özet boş."),
  decisions: strList(300, 20),
  suggestedTasks: objList(
    z.object({ title: str(200), assigneeName: str(120), priority, dueDate: isoDate }).refine((t) => t.title !== null),
    10,
  ),
});
export type MeetingSummary = z.output<typeof meetingSummarySchema>;

/** ASSISTANT çıktısı: markdown cevap + kullanılan kaynak referansları. */
export const assistantAnswerSchema = z.object({
  answer: str(8000).refine((s) => s !== null, "Cevap boş."),
  sources: strList(10, 20),
});

/** REPORT GENERATOR çıktısı. */
export const reportNarrativeSchema = z.object({
  summary: str(2000).refine((s) => s !== null, "Özet boş."),
  highlights: strList(400, 8),
  risks: strList(400, 6),
  nextSteps: strList(400, 6),
});
export type ReportNarrative = z.output<typeof reportNarrativeSchema>;

/** DAILY INSIGHT çıktısı. */
export const dailyInsightSchema = z.object({ insight: str(800).refine((s) => s !== null, "Boş.") });

export const chatRequestSchema = z.object({
  conversationId: z.string().trim().min(1).max(64).optional(),
  message: z.string().trim().min(2, "Mesaj en az 2 karakter olmalı.").max(2000, "Mesaj en fazla 2.000 karakter olabilir."),
});
