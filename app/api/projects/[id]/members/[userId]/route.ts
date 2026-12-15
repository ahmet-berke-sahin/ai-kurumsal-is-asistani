import { ok, route } from "@/lib/api/handler";
import { requireTenant } from "@/lib/tenant/context";
import { removeProjectMember } from "@/services/project.service";

export const DELETE = route<{ id: string; userId: string }>(async (_req, { params }) => {
  const ctx = await requireTenant();
  const { id, userId } = await params;
  await removeProjectMember(ctx, id, userId);
  return ok({ removed: true });
});
