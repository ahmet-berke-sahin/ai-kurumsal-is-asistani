import { ok, rateLimit, route } from "@/lib/api/handler";
import { requireTenant } from "@/lib/tenant/context";
import { deleteConversation, getConversation } from "@/services/ai/work-assistant";

/** GET /api/ai/conversations/:id — sohbet ve mesajları (yalnızca sahibi). */
export const GET = route<{ id: string }>(async (_req, { params }) => {
  const ctx = await requireTenant("ai:use");
  return ok(await getConversation(ctx, (await params).id));
});

/** DELETE /api/ai/conversations/:id — sohbeti sil. */
export const DELETE = route<{ id: string }>(async (_req, { params }) => {
  const ctx = await requireTenant("ai:use");
  rateLimit(`write:${ctx.userId}`, 120);
  await deleteConversation(ctx, (await params).id);
  return ok({ deleted: true });
});
