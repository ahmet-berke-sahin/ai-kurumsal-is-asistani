import { timingSafeEqual } from "node:crypto";
import { AppError, Errors } from "@/lib/errors";

/** CRON_SECRET için en kısa kabul edilen uzunluk; daha kısası tahmin edilebilir sayılır ve uç kapalı kalır. */
export const CRON_SECRET_MIN_LENGTH = 16;

/**
 * Zamanlanmış görev uçlarının kimlik kontrolü: `Authorization: Bearer <CRON_SECRET>`.
 * Gizli değer yoksa/kısaysa uç kapalıdır (503); yanlış değer 401 döner. Karşılaştırma sabit sürelidir.
 */
export function authorizeCron(header: string | null, secret: string | undefined = process.env.CRON_SECRET) {
  if (!secret || secret.length < CRON_SECRET_MIN_LENGTH) {
    throw new AppError("NOT_CONFIGURED", "Zamanlanmış görevler yapılandırılmadı (CRON_SECRET).");
  }
  const match = header?.match(/^Bearer\s+(.+)$/i);
  const given = Buffer.from(match?.[1] ?? "");
  const expected = Buffer.from(secret);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) throw Errors.unauthenticated();
}
