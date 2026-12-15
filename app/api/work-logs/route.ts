import { ok, parseBody, rateLimit, route } from "@/lib/api/handler";
import { requireTenant } from "@/lib/tenant/context";
import { workLogListQuery, workLogSchema } from "@/lib/validations/work";
import { createWorkLog, listWorkLogs } from "@/services/worklog.service";

const query = (req: { nextUrl: URL }) => Object.fromEntries(req.nextUrl.searchParams);

/** GET /api/work-logs?projectId=&from=&to=&q= — kendi iş kayıtlarım. */
export const GET = route(async (req) => {
  const ctx = await requireTenant();
  return ok(await listWorkLogs(ctx, workLogListQuery.parse(query(req))));
});

export const POST = route(async (req) => {
  const ctx = await requireTenant();
  rateLimit(`write:${ctx.userId}`, 120);
  return ok(await createWorkLog(ctx, await parseBody(req, workLogSchema)), { status: 201 });
});
