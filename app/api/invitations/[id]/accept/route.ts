import { ok, rateLimit, requestMeta, route } from "@/lib/api/handler";
import { requireSession } from "@/lib/auth/session";
import { acceptInvitation, switchActiveCompany } from "@/services/company.service";

/** POST /api/invitations/:id/accept — kendi e-postasına gelen daveti kimlikle kabul eder. */
export const POST = route<{ id: string }>(async (req, { params }) => {
  const session = await requireSession();
  rateLimit(`invite-accept:${session.user.id}`, 10);

  const { id } = await params;
  const result = await acceptInvitation(session.user, { id }, requestMeta(req));
  await switchActiveCompany(session.user.id, session.session.id, result.companyId);
  return ok(result);
});
