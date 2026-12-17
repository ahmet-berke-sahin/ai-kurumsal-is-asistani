import { ok, route } from "@/lib/api/handler";
import { authorizeCron } from "@/lib/api/cron-auth";
import { resetDemo } from "@/services/demo.service";

/**
 * Herkese açık demoda (DEMO_MODE="true") demo şirketini her gece baştan kurar.
 * Kimlik: `Authorization: Bearer <CRON_SECRET>` (Vercel Cron bu başlığı kendisi ekler).
 * DEMO_MODE kapalıysa uç çalışmaz (yerel veya gerçek kurulumda demo verisi oluşturmaz).
 */
export const maxDuration = 60;

const handler = route(async (req) => {
  authorizeCron(req.headers.get("authorization"));
  return ok(await resetDemo());
});

export const GET = handler;
export const POST = handler;
