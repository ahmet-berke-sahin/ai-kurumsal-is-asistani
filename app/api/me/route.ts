import { ok, parseBody, rateLimit, route } from "@/lib/api/handler";
import { requireSession } from "@/lib/auth/session";
import { permissionsOf } from "@/lib/permissions/roles";
import { getTenantContext } from "@/lib/tenant/context";
import { updateProfileSchema } from "@/lib/validations/account";
import { listUserCompanies } from "@/services/company.service";
import { getProfile, updateProfile } from "@/services/user.service";

/** GET /api/me — oturumdaki kullanıcı, üyelikleri, aktif şirket ve yetkileri. */
export const GET = route(async () => {
  const session = await requireSession();
  const [companies, ctx] = await Promise.all([listUserCompanies(session.user.id), getTenantContext()]);


  const profile = await getProfile(session.user.id);
  return ok({
    user: profile,
    companies,
    activeCompany: ctx
      ? { id: ctx.companyId, name: ctx.companyName, role: ctx.role, permissions: permissionsOf(ctx.role) }
      : null,
  });
});

/** PATCH /api/me — ad soyad ve unvan güncelleme. */
export const PATCH = route(async (req) => {
  const session = await requireSession();
  rateLimit(`profile:${session.user.id}`, 20);
  const input = await parseBody(req, updateProfileSchema);
  return ok(await updateProfile(session.user.id, input));
});
