import { ok, parseBody, rateLimit, requestMeta, route } from "@/lib/api/handler";
import { requireTenant } from "@/lib/tenant/context";
import { aiBudgetSchema } from "@/lib/validations/ai-admin";
import { updateAiBudget } from "@/services/ai/usage.service";

/** PATCH /api/ai/budget — AI açık/kapalı, aylık bütçe, kişi başı günlük limitler, uyarı eşiği (ADMIN). */
export const PATCH = route(async (req) => {
  const ctx = await requireTenant("ai:budget-manage");
  rateLimit(`ai-budget:${ctx.userId}`, 30);
  return ok(await updateAiBudget(ctx, await parseBody(req, aiBudgetSchema), requestMeta(req)));
});
