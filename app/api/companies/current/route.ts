import { ok, route } from "@/lib/api/handler";
import { requireTenant } from "@/lib/tenant/context";
import { getCompany } from "@/services/company.service";

/** GET /api/companies/current — aktif şirketin bilgileri (şirket oturumdan çözülür). */
export const GET = route(async () => {
  const ctx = await requireTenant("company:read");
  return ok({ ...(await getCompany(ctx)), role: ctx.role });
});
