import { ok, parseBody, rateLimit, requestMeta, route } from "@/lib/api/handler";
import { requireTenant } from "@/lib/tenant/context";
import { modelPriceSchema } from "@/lib/validations/ai-admin";
import { listModelPrices, setModelPrice } from "@/services/ai/usage.service";

/** GET /api/ai/prices — kullanılan modeller ve geçerli fiyatları (ADMIN). */
export const GET = route(async () => {
  const ctx = await requireTenant("ai:usage-read");
  return ok(await listModelPrices(ctx));
});

/** POST /api/ai/prices — şirkete özel model fiyatı; ilgili kayıtların tahmini maliyeti yeniden hesaplanır (ADMIN). */
export const POST = route(async (req) => {
  const ctx = await requireTenant("ai:budget-manage");
  rateLimit(`ai-price:${ctx.userId}`, 30);
  return ok(await setModelPrice(ctx, await parseBody(req, modelPriceSchema), requestMeta(req)), { status: 201 });
});
