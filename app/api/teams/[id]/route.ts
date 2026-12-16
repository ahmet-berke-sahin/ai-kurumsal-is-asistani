import { ok, parseBody, rateLimit, requestMeta, route } from "@/lib/api/handler";
import { requireTenant } from "@/lib/tenant/context";
import { updateTeamSchema } from "@/lib/validations/company";
import { deleteTeam, updateTeam } from "@/services/team.service";

type P = { id: string };

/** PATCH /api/teams/:id — ekip adı/açıklaması (ADMIN). */
export const PATCH = route<P>(async (req, { params }) => {
  const ctx = await requireTenant("team:manage");
  rateLimit(`team-write:${ctx.userId}`, 60);
  return ok(await updateTeam(ctx, (await params).id, await parseBody(req, updateTeamSchema), requestMeta(req)));
});

/** DELETE /api/teams/:id — ekibi siler; projeler korunur (ADMIN). */
export const DELETE = route<P>(async (req, { params }) => {
  const ctx = await requireTenant("team:manage");
  await deleteTeam(ctx, (await params).id, requestMeta(req));
  return ok({ deleted: true });
});
