import { ok, rateLimit, route } from "@/lib/api/handler";
import { requireTenant } from "@/lib/tenant/context";
import { generateDailyInsight } from "@/services/ai/daily-insight";

/** POST /api/ai/daily-insight — bugünün kısa değerlendirmesi (günde bir kez üretilir, sonra önbellekten). */
export const POST = route(async () => {
  const ctx = await requireTenant("ai:use");
  rateLimit(`ai:${ctx.userId}`, 20);
  return ok(await generateDailyInsight(ctx));
});
