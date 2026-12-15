import { ok, parseBody, rateLimit, requestMeta, route } from "@/lib/api/handler";
import { requireSession } from "@/lib/auth/session";
import { createCompanySchema } from "@/lib/validations/company";
import { createCompany, listUserCompanies, switchActiveCompany } from "@/services/company.service";

/** GET /api/companies — kullanıcının üye olduğu şirketler. */
export const GET = route(async () => {
  const session = await requireSession();
  return ok(await listUserCompanies(session.user.id));
});

/** POST /api/companies — yeni şirket oluşturur ve aktif şirket yapar. */
export const POST = route(async (req) => {
  const session = await requireSession();
  rateLimit(`company-create:${session.user.id}`, 5, 60 * 60 * 1000);

  const input = await parseBody(req, createCompanySchema);
  const company = await createCompany(session.user.id, input, requestMeta(req));
  await switchActiveCompany(session.user.id, session.session.id, company.id);

  return ok(company, { status: 201 });
});
