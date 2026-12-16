import { ok, route } from "@/lib/api/handler";
import { requireTenant } from "@/lib/tenant/context";
import { companyOverview } from "@/services/admin.service";

/** GET /api/companies/current/overview — admin paneli özeti (yalnızca sayılar; ADMIN). */
export const GET = route(async () => {
  const ctx = await requireTenant("company:update");
  return ok(await companyOverview(ctx));
});
