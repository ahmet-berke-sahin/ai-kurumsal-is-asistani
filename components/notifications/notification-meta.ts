import {
  AlarmClock,
  AlertTriangle,
  Bell,
  Building2,
  CalendarClock,
  ListChecks,
  Megaphone,
  Wallet,
  type LucideIcon,
} from "lucide-react";

export type NotificationTypeKey =
  | "TASK_DUE_SOON"
  | "TASK_OVERDUE"
  | "TASK_ASSIGNED"
  | "MEETING_REMINDER"
  | "COMPANY_INVITATION"
  | "ANNOUNCEMENT"
  | "AI_BUDGET_WARNING"
  | "SYSTEM";

export const NOTIFICATION_META: Record<NotificationTypeKey, { icon: LucideIcon; tone: string; label: string }> = {
  TASK_DUE_SOON: { icon: AlarmClock, tone: "bg-warning/15 text-warning", label: "Yaklaşan görev" },
  TASK_OVERDUE: { icon: AlertTriangle, tone: "bg-destructive/10 text-destructive", label: "Geciken görev" },
  TASK_ASSIGNED: { icon: ListChecks, tone: "bg-accent text-accent-foreground", label: "Görev ataması" },
  MEETING_REMINDER: { icon: CalendarClock, tone: "bg-chart-2/15 text-chart-2", label: "Toplantı" },
  COMPANY_INVITATION: { icon: Building2, tone: "bg-accent text-accent-foreground", label: "Şirket daveti" },
  ANNOUNCEMENT: { icon: Megaphone, tone: "bg-success/15 text-success", label: "Duyuru" },
  AI_BUDGET_WARNING: { icon: Wallet, tone: "bg-warning/15 text-warning", label: "AI bütçesi" },
  SYSTEM: { icon: Bell, tone: "bg-muted text-muted-foreground", label: "Sistem" },
};

const rtf = new Intl.RelativeTimeFormat("tr-TR", { numeric: "auto" });

/** "3 dakika önce", "dün" gibi göreli zaman. */
export function relativeTime(date: Date | string, now = Date.now()) {
  const diffSec = Math.round((new Date(date).getTime() - now) / 1000);
  const abs = Math.abs(diffSec);
  if (abs < 60) return "az önce";
  if (abs < 3600) return rtf.format(Math.round(diffSec / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diffSec / 3600), "hour");
  if (abs < 86400 * 7) return rtf.format(Math.round(diffSec / 86400), "day");
  return new Date(date).toLocaleDateString("tr-TR", { day: "numeric", month: "short", timeZone: "Europe/Istanbul" });
}
