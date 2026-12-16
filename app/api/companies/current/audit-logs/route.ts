import { ok, route } from "@/lib/api/handler";
import { isAuditCategory } from "@/lib/audit-labels";
import { requireTenant } from "@/lib/tenant/context";
import { listAuditLogs } from "@/services/admin.service";

/** GET /api/companies/current/audit-logs?page=1&kategori=member — şirketin denetim kaydı (ADMIN). */
export const GET = route(async (req) => {
  const ctx = await requireTenant("audit:read");
  const page = Number.parseInt(req.nextUrl.searchParams.get("page") ?? "1", 10);
  const category = req.nextUrl.searchParams.get("kategori");
  return ok(await listAuditLogs(ctx, { page: Number.isFinite(page) ? page : 1, category: isAuditCategory(category) ? category : undefined }));
});
