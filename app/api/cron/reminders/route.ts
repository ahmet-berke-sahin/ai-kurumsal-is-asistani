import { ok, route } from "@/lib/api/handler";
import { authorizeCron } from "@/lib/api/cron-auth";
import { runReminders } from "@/services/reminder.service";

/**
 * Zamanlanmış hatırlatmalar — bir zamanlayıcı (ör. Vercel Cron, sunucu cron'u) tarafından çağrılır.
 * Kimlik: `Authorization: Bearer <CRON_SECRET>`. CRON_SECRET tanımlı değilse uç kapalıdır (503).
 * İdempotenttir: aynı hatırlatma iki kez gönderilmez, sık çağrılması güvenlidir (ör. 15 dakikada bir).
 */
const handler = route(async (req) => {
  authorizeCron(req.headers.get("authorization"));
  return ok(await runReminders(new Date()));
});

export const GET = handler;
export const POST = handler;
