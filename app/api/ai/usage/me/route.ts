import { ok, route } from "@/lib/api/handler";
import { requireTenant } from "@/lib/tenant/context";
import { myAiUsage } from "@/services/ai/usage.service";

/** GET /api/ai/usage/me — kullanıcının kendi AI kullanımı ve limitleri. */
export const GET = route(async () => {
  const ctx = await requireTenant("ai:use");
  return ok(await myAiUsage(ctx));
});
