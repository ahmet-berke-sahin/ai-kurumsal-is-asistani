import { ok, parseBody, rateLimit, route } from "@/lib/api/handler";
import { reportRequestSchema } from "@/lib/validations/report";
import { requireTenant } from "@/lib/tenant/context";
import { createReport, listReports } from "@/services/report.service";

/** GET /api/reports — kullanıcının raporları. */
export const GET = route(async () => {
  const ctx = await requireTenant("report:own");
  return ok(await listReports(ctx));
});

/** POST /api/reports — gerçek verilerden rapor oluştur (AI kullanmaz). */
export const POST = route(async (req) => {
  const ctx = await requireTenant("report:own");
  rateLimit(`write:${ctx.userId}`, 30);
  return ok(await createReport(ctx, await parseBody(req, reportRequestSchema)), { status: 201 });
});
