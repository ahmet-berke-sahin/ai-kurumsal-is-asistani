import { ok, route } from "@/lib/api/handler";
import { requireTenant } from "@/lib/tenant/context";
import { listMembers } from "@/services/company.service";

/** GET /api/companies/current/members — aktif şirketin üyeleri. */
export const GET = route(async () => {
  const ctx = await requireTenant("member:read");
  return ok(await listMembers(ctx));
});
