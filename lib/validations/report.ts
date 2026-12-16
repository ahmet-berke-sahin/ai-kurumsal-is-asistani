import { z } from "zod";
import type { Permission } from "@/lib/permissions/roles";

export const REPORT_TYPES = [
  "DAILY",
  "WEEKLY",
  "MONTHLY",
  "COMPLETED_WORK",
  "PENDING_TASKS",
  "PROJECT",
  "EMPLOYEE",
  "TEAM",
  "COMPANY",
] as const;
export type ReportTypeKey = (typeof REPORT_TYPES)[number];

export const REPORT_TYPE_LABELS: Record<ReportTypeKey, string> = {
  DAILY: "Günlük çalışma raporu",
  WEEKLY: "Haftalık çalışma raporu",
  MONTHLY: "Aylık çalışma raporu",
  COMPLETED_WORK: "Tamamlanan işler raporu",
  PENDING_TASKS: "Bekleyen görevler raporu",
  PROJECT: "Proje raporu",
  EMPLOYEE: "Çalışan raporu",
  TEAM: "Ekip raporu",
  COMPANY: "Şirket genel raporu",
};

/**
 * Her rapor türü için gereken yetki. Arayüz bu tabloyla seçenekleri süzer;
 * asıl kontrol sunucudadır (report.service.ts → buildReportData).
 */
export const REPORT_TYPE_PERMISSION: Record<ReportTypeKey, Permission> = {
  DAILY: "report:own",
  WEEKLY: "report:own",
  MONTHLY: "report:own",
  COMPLETED_WORK: "report:own",
  PENDING_TASKS: "report:own",
  PROJECT: "report:own",
  EMPLOYEE: "report:team",
  TEAM: "report:team",
  COMPANY: "report:company",
};

export const MAX_REPORT_DAYS = 92;

const optionalId = z.string().trim().min(1).max(64).nullable().optional();

export const reportRequestSchema = z
  .object({
    type: z.enum(REPORT_TYPES, { error: "Rapor türü seçin." }),
    from: z.iso.date({ error: "Başlangıç tarihi girin." }),
    to: z.iso.date({ error: "Bitiş tarihi girin." }),
    projectId: optionalId,
    /** Çalışan raporu: şirket üyeliği kimliği (CompanyMember.id). */
    memberId: optionalId,
    teamId: optionalId,
  })
  .refine((r) => r.to >= r.from, { path: ["to"], message: "Bitiş tarihi başlangıçtan önce olamaz." })
  .refine((r) => (Date.parse(r.to) - Date.parse(r.from)) / 86_400_000 < MAX_REPORT_DAYS, {
    path: ["to"],
    message: `Tarih aralığı en fazla ${MAX_REPORT_DAYS} gün olabilir.`,
  })
  .refine((r) => r.type !== "PROJECT" || Boolean(r.projectId), { path: ["projectId"], message: "Proje raporu için proje seçin." })
  .refine((r) => r.type !== "EMPLOYEE" || Boolean(r.memberId), { path: ["memberId"], message: "Çalışan raporu için çalışan seçin." })
  .refine((r) => r.type !== "TEAM" || Boolean(r.teamId), { path: ["teamId"], message: "Ekip raporu için ekip seçin." });
export type ReportRequest = z.infer<typeof reportRequestSchema>;
