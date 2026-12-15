import { ok, parseBody, rateLimit, requestMeta, route } from "@/lib/api/handler";
import { requireTenant } from "@/lib/tenant/context";
import { updateMemberSchema } from "@/lib/validations/company";
import { updateMember } from "@/services/company.service";

/** PATCH /api/companies/current/members/:memberId — rol veya durum güncelleme (ADMIN). */
export const PATCH = route<{ memberId: string }>(async (req, { params }) => {
  const ctx = await requireTenant();
  rateLimit(`member-update:${ctx.userId}`, 30);

  const { memberId } = await params;
  const input = await parseBody(req, updateMemberSchema);
  return ok(await updateMember(ctx, memberId, input, requestMeta(req)));
});
