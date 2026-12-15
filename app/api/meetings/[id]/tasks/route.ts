import { ok, parseBody, rateLimit, route } from "@/lib/api/handler";
import { requireTenant } from "@/lib/tenant/context";
import { taskSchema } from "@/lib/validations/work";
import { createTask } from "@/services/task.service";

/** POST /api/meetings/:id/tasks — toplantıdan görev oluştur (meetingId sunucuda URL'den alınır). */
export const POST = route<{ id: string }>(async (req, { params }) => {
  const ctx = await requireTenant("task:create");
  rateLimit(`write:${ctx.userId}`, 120);
  const input = await parseBody(req, taskSchema);
  return ok(await createTask(ctx, { ...input, meetingId: (await params).id }, { source: "MEETING" }), { status: 201 });
});
