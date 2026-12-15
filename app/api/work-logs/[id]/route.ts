import { ok, parseBody, rateLimit, route } from "@/lib/api/handler";
import { requireTenant } from "@/lib/tenant/context";
import { workLogUpdateSchema } from "@/lib/validations/work";
import { deleteWorkLog, getWorkLog, updateWorkLog } from "@/services/worklog.service";

type P = { id: string };

export const GET = route<P>(async (_req, { params }) => {
  const ctx = await requireTenant();
  return ok(await getWorkLog(ctx, (await params).id));
});

export const PATCH = route<P>(async (req, { params }) => {
  const ctx = await requireTenant();
  rateLimit(`write:${ctx.userId}`, 120);
  return ok(await updateWorkLog(ctx, (await params).id, await parseBody(req, workLogUpdateSchema)));
});

export const DELETE = route<P>(async (_req, { params }) => {
  const ctx = await requireTenant();
  await deleteWorkLog(ctx, (await params).id);
  return ok({ deleted: true });
});
