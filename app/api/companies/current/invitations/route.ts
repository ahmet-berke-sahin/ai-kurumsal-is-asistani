import { ok, parseBody, rateLimit, requestMeta, route } from "@/lib/api/handler";
import { requireTenant } from "@/lib/tenant/context";
import { createInvitationSchema } from "@/lib/validations/company";
import { createInvitation, listInvitations } from "@/services/company.service";

/** GET /api/companies/current/invitations — bekleyen davetler (ADMIN). */
export const GET = route(async () => {
  const ctx = await requireTenant("member:invite");
  return ok(await listInvitations(ctx));
});

/**
 * POST /api/companies/current/invitations — yeni davet (ADMIN).
 * Yanıttaki `inviteUrl` yalnızca bir kez döner; veritabanında token'ın hash'i saklanır.
 */
export const POST = route(async (req) => {
  const ctx = await requireTenant("member:invite");
  rateLimit(`invite:${ctx.companyId}`, 30, 60 * 60 * 1000);

  const input = await parseBody(req, createInvitationSchema);
  const { invitation, token } = await createInvitation(ctx, input, requestMeta(req));
  const origin = process.env.NEXT_PUBLIC_APP_URL ?? req.nextUrl.origin;

  return ok({ invitation, inviteUrl: `${origin}/davet/${token}` }, { status: 201 });
});
