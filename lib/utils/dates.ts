import { appConfig } from "@/config/app.config";

/**
 * Saat dilimine duyarlı tarih yardımcıları.
 *
 * Sunucu UTC'de çalışabilir; "bugün" ise kullanıcı için İstanbul saatine göredir.
 * Bu yüzden gün sınırları her zaman yapılandırılmış saat diliminde hesaplanır.
 */
const TZ = appConfig.timeZone;

function partsIn(date: Date, timeZone = TZ) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return { year: get("year"), month: get("month"), day: get("day"), hour: get("hour"), minute: get("minute"), second: get("second") };
}

/** Saat diliminin verilen andaki UTC farkı (dakika). İstanbul için +180. */
export function tzOffsetMinutes(date: Date, timeZone = TZ) {
  const p = partsIn(date, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return Math.round((asUtc - Math.floor(date.getTime() / 1000) * 1000) / 60000);
}

/** Verilen anın, saat dilimindeki gününün başlangıcı (00:00) — UTC Date olarak. */
export function startOfDay(date: Date, timeZone = TZ) {
  const p = partsIn(date, timeZone);
  const utcMidnight = Date.UTC(p.year, p.month - 1, p.day);
  const offset = tzOffsetMinutes(new Date(utcMidnight), timeZone);
  return new Date(utcMidnight - offset * 60000);
}

export function addDays(date: Date, days: number) {
  return new Date(date.getTime() + days * 86_400_000);
}

/** Saat dilimindeki takvim günü anahtarı: "2026-12-15" */
export function dayKey(date: Date, timeZone = TZ) {
  const p = partsIn(date, timeZone);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

/** Saat dilimindeki saat (0–23). */
export function hourIn(date: Date, timeZone = TZ) {
  return partsIn(date, timeZone).hour;
}

/**
 * PostgreSQL `DATE` sütunları (ör. WorkLog.workDate) Prisma'da UTC gece yarısı olarak gelir.
 * Takvim günü anahtarını UTC üzerinden almak gerekir.
 */
export function dateOnlyKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

export function greetingFor(date: Date) {
  const h = hourIn(date);
  if (h < 6) return "İyi geceler";
  if (h < 12) return "Günaydın";
  if (h < 18) return "İyi günler";
  return "İyi akşamlar";
}

const dayLabelFmt = new Intl.DateTimeFormat("tr-TR", { weekday: "short", timeZone: TZ });
export function shortWeekday(date: Date) {
  return dayLabelFmt.format(date);
}
