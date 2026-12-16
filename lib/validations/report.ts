import { z } from "zod";

/** Aşama 4'te kişisel ve proje raporları. Çalışan/şirket raporları Aşama 5'te (yönetim paneli). */
export const REPORT_TYPES = ["DAILY", "WEEKLY", "MONTHLY", "COMPLETED_WORK", "PENDING_TASKS", "PROJECT"] as const;
export type ReportTypeKey = (typeof REPORT_TYPES)[number];

export const REPORT_TYPE_LABELS: Record<ReportTypeKey, string> = {
  DAILY: "Günlük çalışma raporu",
  WEEKLY: "Haftalık çalışma raporu",
  MONTHLY: "Aylık çalışma raporu",
  COMPLETED_WORK: "Tamamlanan işler raporu",
  PENDING_TASKS: "Bekleyen görevler raporu",
  PROJECT: "Proje raporu",
};

export const MAX_REPORT_DAYS = 92;

export const reportRequestSchema = z
  .object({
    type: z.enum(REPORT_TYPES, { error: "Rapor türü seçin." }),
    from: z.iso.date({ error: "Başlangıç tarihi girin." }),
    to: z.iso.date({ error: "Bitiş tarihi girin." }),
    projectId: z.string().trim().min(1).max(64).nullable().optional(),
  })
  .refine((r) => r.to >= r.from, { path: ["to"], message: "Bitiş tarihi başlangıçtan önce olamaz." })
  .refine((r) => (Date.parse(r.to) - Date.parse(r.from)) / 86_400_000 < MAX_REPORT_DAYS, {
    path: ["to"],
    message: `Tarih aralığı en fazla ${MAX_REPORT_DAYS} gün olabilir.`,
  })
  .refine((r) => r.type !== "PROJECT" || Boolean(r.projectId), { path: ["projectId"], message: "Proje raporu için proje seçin." });
export type ReportRequest = z.infer<typeof reportRequestSchema>;
