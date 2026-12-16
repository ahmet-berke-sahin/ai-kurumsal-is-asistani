import { z } from "zod";
import { workLogAiSchema } from "./ai";

/**
 * İş yönetimi modülleri için doğrulama şemaları.
 * Hem istemci formları hem API route'ları aynı şemaları kullanır.
 */

const id = z.string().trim().min(1).max(64);
const optionalId = id.nullable().optional();

const text = (label: string, min: number, max: number) =>
  z
    .string({ error: `${label} gerekli.` })
    .trim()
    .min(min, min === 1 ? `${label} boş olamaz.` : `${label} en az ${min} karakter olmalı.`)
    .max(max, `${label} en fazla ${max} karakter olabilir.`);

const optionalText = (label: string, max: number) =>
  z
    .string()
    .trim()
    .max(max, `${label} en fazla ${max} karakter olabilir.`)
    .transform((v) => v || null)
    .nullable()
    .optional();

/** "YYYY-MM-DD" — boş string null'a çevrilir. */
const dateInput = z
  .string()
  .trim()
  .transform((v) => v || null)
  .pipe(z.iso.date({ error: "Geçerli bir tarih girin." }).nullable())
  .nullable()
  .optional();

const requiredDate = z.iso.date({ error: "Geçerli bir tarih girin." });

/** "YYYY-MM-DDTHH:mm" (datetime-local) */
const localDateTime = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Geçerli bir tarih ve saat girin.");

const lines = (label: string) =>
  z
    .array(z.string().trim().max(300, `${label} satırları en fazla 300 karakter olabilir.`))
    .max(30, `En fazla 30 ${label.toLocaleLowerCase("tr-TR")} girilebilir.`)
    .transform((arr) => arr.filter(Boolean));

export const TASK_STATUSES = ["TODO", "IN_PROGRESS", "WAITING", "DONE"] as const;
export const PRIORITIES = ["LOW", "MEDIUM", "HIGH", "URGENT"] as const;
export const PROJECT_STATUSES = ["PLANNING", "ACTIVE", "ON_HOLD", "COMPLETED", "CANCELLED"] as const;

const statusField = z.enum(TASK_STATUSES, { error: "Geçersiz durum." });
const priorityField = z.enum(PRIORITIES, { error: "Geçersiz öncelik." });

// ---------------------------------------------------------------- Projeler

export const projectSchema = z
  .object({
    name: text("Proje adı", 2, 120),
    description: optionalText("Açıklama", 2000),
    status: z.enum(PROJECT_STATUSES, { error: "Geçersiz durum." }).default("PLANNING"),
    startDate: dateInput,
    endDate: dateInput,
    teamId: optionalId,
  })
  .refine((v) => !v.startDate || !v.endDate || v.endDate >= v.startDate, {
    message: "Bitiş tarihi başlangıçtan önce olamaz.",
    path: ["endDate"],
  });
export type ProjectInput = z.infer<typeof projectSchema>;

export const projectUpdateSchema = z
  .object({
    name: text("Proje adı", 2, 120).optional(),
    description: optionalText("Açıklama", 2000),
    status: z.enum(PROJECT_STATUSES, { error: "Geçersiz durum." }).optional(),
    startDate: dateInput,
    endDate: dateInput,
    teamId: optionalId,
  })
  .refine((v) => !v.startDate || !v.endDate || v.endDate >= v.startDate, {
    message: "Bitiş tarihi başlangıçtan önce olamaz.",
    path: ["endDate"],
  });
export type ProjectUpdateInput = z.infer<typeof projectUpdateSchema>;

export const projectMembersSchema = z.object({
  userIds: z.array(id).min(1, "En az bir kişi seçin.").max(50),
});

// ---------------------------------------------------------------- Görevler

export const taskSchema = z.object({
  title: text("Görev başlığı", 2, 200),
  description: optionalText("Açıklama", 5000),
  status: statusField.default("TODO"),
  priority: priorityField.default("MEDIUM"),
  dueDate: dateInput,
  assigneeId: optionalId,
  projectId: optionalId,
  meetingId: optionalId,
  workLogId: optionalId,
});
export type TaskInput = z.infer<typeof taskSchema>;

export const taskUpdateSchema = z.object({
  title: text("Görev başlığı", 2, 200).optional(),
  description: optionalText("Açıklama", 5000),
  status: statusField.optional(),
  priority: priorityField.optional(),
  dueDate: dateInput,
  assigneeId: optionalId,
  projectId: optionalId,
  /** Kanban'da sütun içi sıralama. */
  position: z.number().finite().optional(),
});
export type TaskUpdateInput = z.infer<typeof taskUpdateSchema>;

export const taskListQuery = z.object({
  scope: z.enum(["mine", "created", "all"]).default("all"),
  status: statusField.optional(),
  priority: priorityField.optional(),
  projectId: id.optional(),
  assigneeId: id.optional(),
  q: z.string().trim().max(100).optional(),
  /** Teslim tarihi filtresi: geciken, bugün, bu hafta (bugünden itibaren 7 gün), tarihsiz. */
  due: z.enum(["overdue", "today", "week", "none"]).optional(),
  /** due: açıklar önce teslim tarihine göre · priority: önce acil · updated: son değişen · created: en yeni. */
  sort: z.enum(["due", "priority", "updated", "created"]).default("due"),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
});
export type TaskListQuery = z.infer<typeof taskListQuery>;

export const TASK_DUE_FILTER_LABELS = { overdue: "Gecikenler", today: "Bugün teslim", week: "7 gün içinde", none: "Teslim tarihi yok" } as const;
export const TASK_SORT_LABELS = { due: "Teslim tarihi", priority: "Öncelik", updated: "Son güncellenen", created: "En yeni" } as const;

// ---------------------------------------------------------------- İş kayıtları

export const workLogSchema = z.object({
  title: text("Başlık", 2, 200),
  content: text("İçerik", 3, 10000),
  workDate: requiredDate,
  projectId: optionalId,
  category: optionalText("Kategori", 60),
  priority: priorityField.nullable().optional(),
  completedItems: lines("Tamamlanan iş").default([]),
  pendingItems: lines("Bekleyen iş").default([]),
  /** Yalnızca oluştururken: kullanıcının onayladığı AI analizi ve görevler. */
  ai: workLogAiSchema,
});
export type WorkLogInput = z.infer<typeof workLogSchema>;

export const workLogUpdateSchema = workLogSchema.omit({ ai: true }).partial();
export type WorkLogUpdateInput = z.infer<typeof workLogUpdateSchema>;

export const workLogListQuery = z.object({
  projectId: id.optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  q: z.string().trim().max(100).optional(),
  category: z.string().trim().min(1).max(60).optional(),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
});
export type WorkLogListQuery = z.infer<typeof workLogListQuery>;

// ---------------------------------------------------------------- Toplantılar

const meetingBase = z.object({
  title: text("Toplantı başlığı", 2, 200),
  description: optionalText("Açıklama", 5000),
  startsAt: localDateTime,
  endsAt: localDateTime.nullable().optional().or(z.literal("").transform(() => null)),
  location: optionalText("Konum", 200),
  projectId: optionalId,
  participantIds: z.array(id).max(100).default([]),
});

export const meetingSchema = meetingBase.refine((v) => !v.endsAt || v.endsAt > v.startsAt, {
  message: "Bitiş saati başlangıçtan sonra olmalı.",
  path: ["endsAt"],
});
export type MeetingInput = z.infer<typeof meetingSchema>;

export const meetingUpdateSchema = meetingBase
  .partial()
  .extend({ decisions: lines("Karar").optional() })
  .refine((v) => !v.endsAt || !v.startsAt || v.endsAt > v.startsAt, {
    message: "Bitiş saati başlangıçtan sonra olmalı.",
    path: ["endsAt"],
  });
export type MeetingUpdateInput = z.infer<typeof meetingUpdateSchema>;

export const meetingNoteSchema = z.object({ content: text("Not", 1, 5000) });

// ---------------------------------------------------------------- Notlar

export const noteSchema = z.object({
  title: text("Başlık", 1, 200),
  content: text("İçerik", 1, 20000),
  visibility: z.enum(["PRIVATE", "COMPANY"], { error: "Geçersiz görünürlük." }).default("PRIVATE"),
  projectId: optionalId,
  pinned: z.boolean().default(false),
});
export type NoteInput = z.infer<typeof noteSchema>;

export const noteUpdateSchema = noteSchema.partial();
export type NoteUpdateInput = z.infer<typeof noteUpdateSchema>;
