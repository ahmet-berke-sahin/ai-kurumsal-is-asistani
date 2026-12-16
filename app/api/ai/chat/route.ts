import { ok, parseBody, rateLimit, route } from "@/lib/api/handler";
import { chatRequestSchema } from "@/lib/validations/ai";
import { requireTenant } from "@/lib/tenant/context";
import { sendMessage } from "@/services/ai/work-assistant";

/** POST /api/ai/chat — asistana soru sor. conversationId yoksa yeni sohbet başlar. */
export const POST = route(async (req) => {
  const ctx = await requireTenant("ai:use");
  rateLimit(`ai:${ctx.userId}`, 20);
  return ok(await sendMessage(ctx, await parseBody(req, chatRequestSchema)), { status: 201 });
});
