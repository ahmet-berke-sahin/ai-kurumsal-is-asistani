import { ok, parseBody, rateLimit, requestMeta, route } from "@/lib/api/handler";
import { requireTenant } from "@/lib/tenant/context";
import { createTeamSchema } from "@/lib/validations/company";
import { createTeam, listTeams } from "@/services/team.service";

/** GET /api/teams — ADMIN tüm ekipleri, ekip yöneticisi lideri olduğu ekipleri görür. */
export const GET = route(async () => {
  const ctx = await requireTenant();
  return ok(await listTeams(ctx));
});

/** POST /api/teams — yeni ekip (ADMIN). */
export const POST = route(async (req) => {
  const ctx = await requireTenant("team:manage");
  rateLimit(`team-write:${ctx.userId}`, 60);
  return ok(await createTeam(ctx, await parseBody(req, createTeamSchema), requestMeta(req)), { status: 201 });
});
