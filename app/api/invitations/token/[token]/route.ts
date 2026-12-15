import { clientIp, ok, rateLimit, requestMeta, route } from "@/lib/api/handler";
import { requireSession } from "@/lib/auth/session";
import { invitationTokenSchema } from "@/lib/validations/company";
import { acceptInvitation, getInvitationPreview, switchActiveCompany } from "@/services/company.service";

/** GET /api/invitations/token/:token — davet önizlemesi (giriş gerektirmez, IP bazlı sınırlı). */
export const GET = route<{ token: string }>(async (req, { params }) => {
  rateLimit(`invite-preview:${clientIp(req)}`, 20);
  const token = invitationTokenSchema.parse((await params).token);
  return ok(await getInvitationPreview(token));
});

/** POST /api/invitations/token/:token — davet bağlantısıyla şirkete katılma. */
export const POST = route<{ token: string }>(async (req, { params }) => {
  const session = await requireSession();
  rateLimit(`invite-accept:${session.user.id}`, 10);

  const token = invitationTokenSchema.parse((await params).token);
  const result = await acceptInvitation(session.user, { token }, requestMeta(req));
  await switchActiveCompany(session.user.id, session.session.id, result.companyId);
  return ok(result);
});
