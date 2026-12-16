import { ok, rateLimit, route } from "@/lib/api/handler";
import { requireTenant } from "@/lib/tenant/context";
import { deleteReport, getReport } from "@/services/report.service";

export const GET = route<{ id: string }>(async (_req, { params }) => {
  const ctx = await requireTenant("report:own");
  return ok(await getReport(ctx, (await params).id));
});

export const DELETE = route<{ id: string }>(async (_req, { params }) => {
  const ctx = await requireTenant("report:own");
  rateLimit(`write:${ctx.userId}`, 120);
  await deleteReport(ctx, (await params).id);
  return ok({ deleted: true });
});
