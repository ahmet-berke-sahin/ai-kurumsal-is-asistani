import { ok, parseBody, rateLimit, route } from "@/lib/api/handler";
import { requireTenant } from "@/lib/tenant/context";
import { projectUpdateSchema } from "@/lib/validations/work";
import { deleteProject, getProject, updateProject } from "@/services/project.service";

type P = { id: string };

export const GET = route<P>(async (_req, { params }) => {
  const ctx = await requireTenant();
  return ok(await getProject(ctx, (await params).id));
});

export const PATCH = route<P>(async (req, { params }) => {
  const ctx = await requireTenant();
  rateLimit(`write:${ctx.userId}`, 120);
  return ok(await updateProject(ctx, (await params).id, await parseBody(req, projectUpdateSchema)));
});

export const DELETE = route<P>(async (_req, { params }) => {
  const ctx = await requireTenant();
  await deleteProject(ctx, (await params).id);
  return ok({ deleted: true });
});
