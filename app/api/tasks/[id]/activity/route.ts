import { ok, route } from "@/lib/api/handler";
import { requireTenant } from "@/lib/tenant/context";
import { taskActivity } from "@/services/task.service";

/** GET /api/tasks/:id/activity — görev geçmişi. */
export const GET = route<{ id: string }>(async (_req, { params }) => {
  const ctx = await requireTenant();
  return ok(await taskActivity(ctx, (await params).id));
});
