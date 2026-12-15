import { ok, parseBody, rateLimit, route } from "@/lib/api/handler";
import { requireSession } from "@/lib/auth/session";
import { switchCompanySchema } from "@/lib/validations/company";
import { switchActiveCompany } from "@/services/company.service";

/**
 * POST /api/companies/active — aktif şirketi değiştirir.
 * İstemcinin gönderdiği companyId yalnızca bir "istek"tir; servis üyeliği doğrular.
 */
export const POST = route(async (req) => {
  const session = await requireSession();
  rateLimit(`company-switch:${session.user.id}`, 30);

  const { companyId } = await parseBody(req, switchCompanySchema);
  await switchActiveCompany(session.user.id, session.session.id, companyId);
  return ok({ companyId });
});
