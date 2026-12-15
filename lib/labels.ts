/** Veritabanı enum değerlerinin Türkçe karşılıkları ve görsel tonları (tek kaynak). */

export const TASK_STATUS = {
  TODO: { label: "Yapılacak", tone: "bg-muted text-muted-foreground" },
  IN_PROGRESS: { label: "Devam Ediyor", tone: "bg-accent text-accent-foreground" },
  WAITING: { label: "Bekliyor", tone: "bg-warning/15 text-[oklch(0.5_0.12_70)]" },
  DONE: { label: "Tamamlandı", tone: "bg-success/15 text-[oklch(0.45_0.11_155)]" },
} as const;

export const PRIORITY = {
  LOW: { label: "Düşük", dot: "bg-muted-foreground/50" },
  MEDIUM: { label: "Orta", dot: "bg-chart-2" },
  HIGH: { label: "Yüksek", dot: "bg-warning" },
  URGENT: { label: "Acil", dot: "bg-destructive" },
} as const;

export const PROJECT_STATUS = {
  PLANNING: "Planlanıyor",
  ACTIVE: "Aktif",
  ON_HOLD: "Beklemede",
  COMPLETED: "Tamamlandı",
  CANCELLED: "İptal",
} as const;

export type TaskStatusKey = keyof typeof TASK_STATUS;
export type PriorityKey = keyof typeof PRIORITY;

/** Seçim kutuları için düz etiket listeleri. */
export const TASK_STATUS_LABELS = Object.fromEntries(
  Object.entries(TASK_STATUS).map(([k, v]) => [k, v.label]),
) as Record<TaskStatusKey, string>;
export const PRIORITY_LABELS = Object.fromEntries(
  Object.entries(PRIORITY).map(([k, v]) => [k, v.label]),
) as Record<PriorityKey, string>;
export type ProjectStatusKey = keyof typeof PROJECT_STATUS;
