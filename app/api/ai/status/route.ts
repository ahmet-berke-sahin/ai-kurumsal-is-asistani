import { ok, route } from "@/lib/api/handler";
import { requireTenant } from "@/lib/tenant/context";
import { aiStatus } from "@/services/ai/provider";
import { usageSnapshot } from "@/services/ai/ai.service";

/** GET /api/ai/status — sağlayıcı durumu (anahtar içermez) ve kullanıcının bugünkü kullanımı. */
export const GET = route(async () => {
  const ctx = await requireTenant();
  const usage = await usageSnapshot(ctx);
  return ok({
    ...aiStatus(),
    aiEnabled: usage.aiEnabled,
    today: { requests: usage.todayRequests, limit: usage.perUserDailyRequests },
  });
});
