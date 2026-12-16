import { ok, parseBody, rateLimit, requestMeta, route } from "@/lib/api/handler";
import { requireTenant } from "@/lib/tenant/context";
import { updateCompanySchema } from "@/lib/validations/company";
import { getCompany, updateCompany } from "@/services/company.service";

/** GET /api/companies/current — aktif şirketin bilgileri (şirket oturumdan çözülür). */
export const GET = route(async () => {
  const ctx = await requireTenant("company:read");
  return ok({ ...(await getCompany(ctx)), role: ctx.role });
});

/** PATCH /api/companies/current — şirket adı ve açıklaması (ADMIN). */
export const PATCH = route(async (req) => {
  const ctx = await requireTenant("company:update");
  rateLimit(`company-update:${ctx.userId}`, 30);
  return ok(await updateCompany(ctx, await parseBody(req, updateCompanySchema), requestMeta(req)));
});
