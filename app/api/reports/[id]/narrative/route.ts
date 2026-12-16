import { ok, rateLimit, route } from "@/lib/api/handler";
import { requireTenant } from "@/lib/tenant/context";
import { generateNarrative } from "@/services/ai/report-generator";

/** POST /api/reports/:id/narrative — rapor verisinden AI yorumu üretir (gerçek verilerden ayrı saklanır). */
export const POST = route<{ id: string }>(async (_req, { params }) => {
  const ctx = await requireTenant("ai:use");
  rateLimit(`ai:${ctx.userId}`, 20);
  return ok(await generateNarrative(ctx, (await params).id));
});
