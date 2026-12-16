import { ok, parseBody, rateLimit, requestMeta, route } from "@/lib/api/handler";
import { requireTenant } from "@/lib/tenant/context";
import { updateTeamMemberSchema } from "@/lib/validations/company";
import { removeTeamMember, setTeamLead } from "@/services/team.service";

type P = { id: string; memberId: string };

/** PATCH /api/teams/:id/members/:memberId — { isLead } ekip liderliği (ADMIN). */
export const PATCH = route<P>(async (req, { params }) => {
  const ctx = await requireTenant("team:manage");
  rateLimit(`team-write:${ctx.userId}`, 60);
  const { id, memberId } = await params;
  const { isLead } = await parseBody(req, updateTeamMemberSchema);
  await setTeamLead(ctx, id, memberId, isLead, requestMeta(req));
  return ok({ isLead });
});

/** DELETE /api/teams/:id/members/:memberId — çalışanı ekipten çıkarır (ADMIN). */
export const DELETE = route<P>(async (req, { params }) => {
  const ctx = await requireTenant("team:manage");
  const { id, memberId } = await params;
  await removeTeamMember(ctx, id, memberId, requestMeta(req));
  return ok({ removed: true });
});
