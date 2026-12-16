import { ok, parseBody, rateLimit, requestMeta, route } from "@/lib/api/handler";
import { requireTenant } from "@/lib/tenant/context";
import { logoSchema } from "@/lib/validations/company";
import { setCompanyLogo } from "@/services/company.service";

/** PUT /api/companies/current/logo — { dataUrl } şirket logosu (PNG/JPEG/WebP, ≤100 KB; ADMIN). */
export const PUT = route(async (req) => {
  const ctx = await requireTenant("company:update");
  rateLimit(`logo:${ctx.userId}`, 10);
  const { dataUrl } = await parseBody(req, logoSchema);
  await setCompanyLogo(ctx, dataUrl, requestMeta(req));
  return ok({ logoUrl: dataUrl });
});

/** DELETE /api/companies/current/logo — logoyu kaldırır (ADMIN). */
export const DELETE = route(async (req) => {
  const ctx = await requireTenant("company:update");
  await setCompanyLogo(ctx, null, requestMeta(req));
  return ok({ logoUrl: null });
});
