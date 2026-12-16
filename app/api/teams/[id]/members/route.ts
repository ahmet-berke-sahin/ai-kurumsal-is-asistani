import { ok, parseBody, rateLimit, requestMeta, route } from "@/lib/api/handler";
import { requireTenant } from "@/lib/tenant/context";
import { addTeamMemberSchema } from "@/lib/validations/company";
import { addTeamMember } from "@/services/team.service";

/** POST /api/teams/:id/members — { memberId, isLead } ekibe çalışan ekler (ADMIN). */
export const POST = route<{ id: string }>(async (req, { params }) => {
  const ctx = await requireTenant("team:manage");
  rateLimit(`team-write:${ctx.userId}`, 60);
  await addTeamMember(ctx, (await params).id, await parseBody(req, addTeamMemberSchema), requestMeta(req));
  return ok({ added: true }, { status: 201 });
});
