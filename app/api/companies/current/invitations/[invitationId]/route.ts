import { ok, requestMeta, route } from "@/lib/api/handler";
import { requireTenant } from "@/lib/tenant/context";
import { revokeInvitation } from "@/services/company.service";

/** DELETE /api/companies/current/invitations/:invitationId — daveti iptal eder (ADMIN). */
export const DELETE = route<{ invitationId: string }>(async (req, { params }) => {
  const ctx = await requireTenant("member:invite");
  const { invitationId } = await params;
  await revokeInvitation(ctx, invitationId, requestMeta(req));
  return ok({ revoked: true });
});
