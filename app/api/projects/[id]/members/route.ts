import { ok, parseBody, rateLimit, route } from "@/lib/api/handler";
import { requireTenant } from "@/lib/tenant/context";
import { projectMembersSchema } from "@/lib/validations/work";
import { addProjectMembers } from "@/services/project.service";

/** POST /api/projects/:id/members — { userIds } üye ekle. */
export const POST = route<{ id: string }>(async (req, { params }) => {
  const ctx = await requireTenant();
  rateLimit(`write:${ctx.userId}`, 120);
  const { userIds } = await parseBody(req, projectMembersSchema);
  return ok({ added: await addProjectMembers(ctx, (await params).id, userIds) });
});
