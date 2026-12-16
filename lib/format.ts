import { appConfig } from "@/config/app.config";

/** Görüntüleme için tarih biçimlendiricileri (saat dilimi: yapılandırma). Sunucu ve istemcide aynı sonucu verir. */
const TZ = appConfig.timeZone;
const f = (o: Intl.DateTimeFormatOptions, tz: string = TZ) => new Intl.DateTimeFormat("tr-TR", { timeZone: tz, ...o });

const date = f({ day: "numeric", month: "short", year: "numeric" });
const dateShort = f({ day: "numeric", month: "short" });
const dateOnly = f({ day: "numeric", month: "long", year: "numeric", weekday: "long" }, "UTC");
const dateOnlyShort = f({ day: "numeric", month: "short", year: "numeric" }, "UTC");
const dateTime = f({ day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const time = f({ hour: "2-digit", minute: "2-digit" });
const weekday = f({ weekday: "long", day: "numeric", month: "long" });

const usd2 = new Intl.NumberFormat("tr-TR", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const usd4 = new Intl.NumberFormat("tr-TR", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 4 });
const int = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 });
const compact = new Intl.NumberFormat("tr-TR", { notation: "compact", maximumFractionDigits: 1 });

type D = Date | string;
export const fmt = {
  date: (d: D) => date.format(new Date(d)),
  dateShort: (d: D) => dateShort.format(new Date(d)),
  /** PostgreSQL DATE sütunları (UTC gece yarısı) için. */
  dateOnly: (d: D) => dateOnly.format(new Date(d)),
  dateOnlyShort: (d: D) => dateOnlyShort.format(new Date(d)),
  dateTime: (d: D) => dateTime.format(new Date(d)),
  time: (d: D) => time.format(new Date(d)),
  weekday: (d: D) => weekday.format(new Date(d)),
  /** USD; 1 sentten küçük tutarlar 4 ondalıkla (ör. $0,0012). */
  usd: (n: number) => (n > 0 && n < 0.01 ? usd4 : usd2).format(n),
  /** Birim fiyat (ör. 1M token başına) veya grafik ekseni: en az 2, en çok 4 ondalık. */
  usdPrice: (n: number) => usd4.format(n),
  int: (n: number) => int.format(n),
  /** 1,2 B / 3,4 Mn gibi kısa sayı. */
  compact: (n: number) => compact.format(n),
};
