import { ok, route } from "@/lib/api/handler";
import { requireTenant } from "@/lib/tenant/context";
import { listConversations } from "@/services/ai/work-assistant";

/** GET /api/ai/conversations — kullanıcının geçmiş sohbetleri. */
export const GET = route(async () => {
  const ctx = await requireTenant("ai:use");
  return ok(await listConversations(ctx));
});
