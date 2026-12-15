import { ok, parseBody, rateLimit, route } from "@/lib/api/handler";
import { requireTenant } from "@/lib/tenant/context";
import { taskUpdateSchema } from "@/lib/validations/work";
import { deleteTask, getTask, updateTask } from "@/services/task.service";

type P = { id: string };

export const GET = route<P>(async (_req, { params }) => {
  const ctx = await requireTenant();
  return ok(await getTask(ctx, (await params).id));
});

/** PATCH /api/tasks/:id — alan güncelleme veya Kanban taşıma ({ status, position }). */
export const PATCH = route<P>(async (req, { params }) => {
  const ctx = await requireTenant();
  rateLimit(`write:${ctx.userId}`, 240);
  return ok(await updateTask(ctx, (await params).id, await parseBody(req, taskUpdateSchema)));
});

export const DELETE = route<P>(async (_req, { params }) => {
  const ctx = await requireTenant();
  await deleteTask(ctx, (await params).id);
  return ok({ deleted: true });
});
