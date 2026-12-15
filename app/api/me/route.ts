import { ok, route } from "@/lib/api/handler";
import { requireSession } from "@/lib/auth/session";
import { permissionsOf } from "@/lib/permissions/roles";
import { getTenantContext } from "@/lib/tenant/context";
import { listUserCompanies } from "@/services/company.service";

/** GET /api/me — oturumdaki kullanıcı, üyelikleri, aktif şirket ve yetkileri. */
export const GET = route(async () => {
  const session = await requireSession();
  const [companies, ctx] = await Promise.all([listUserCompanies(session.user.id), getTenantContext()]);

  return ok({
    user: {
      id: session.user.id,
      name: session.user.name,
      email: session.user.email,
      image: session.user.image ?? null,
    },
    companies,
    activeCompany: ctx
      ? { id: ctx.companyId, name: ctx.companyName, role: ctx.role, permissions: permissionsOf(ctx.role) }
      : null,
  });
});
