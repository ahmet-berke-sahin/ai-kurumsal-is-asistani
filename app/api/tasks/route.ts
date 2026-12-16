import { ok, parseBody, rateLimit, route } from "@/lib/api/handler";
import { requireTenant } from "@/lib/tenant/context";
import { taskListQuery, taskSchema } from "@/lib/validations/work";
import { createTask, listTasksPage } from "@/services/task.service";

const query = (req: { nextUrl: URL }) => Object.fromEntries(req.nextUrl.searchParams);

/**
 * GET /api/tasks?scope=mine|created|all&status=&priority=&projectId=&assigneeId=&q=&due=overdue|today|week|none&sort=due|priority|updated|created&page=
 * Sayfalı yanıt: { items, total, page, pageCount, pageSize } (25'er).
 */
export const GET = route(async (req) => {
  const ctx = await requireTenant();
  return ok(await listTasksPage(ctx, taskListQuery.parse(query(req))));
});

/** POST /api/tasks — görev oluştur. Başkasına atama task:assign gerektirir. */
export const POST = route(async (req) => {
  const ctx = await requireTenant("task:create");
  rateLimit(`write:${ctx.userId}`, 120);
  return ok(await createTask(ctx, await parseBody(req, taskSchema)), { status: 201 });
});
