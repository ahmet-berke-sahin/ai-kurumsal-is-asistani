import { ok, parseBody, rateLimit, route } from "@/lib/api/handler";
import { requireTenant } from "@/lib/tenant/context";
import { projectSchema } from "@/lib/validations/work";
import { createProject, listProjects } from "@/services/project.service";

/** GET /api/projects?status= — görünür projeler (ilerleme dahil). */
export const GET = route(async (req) => {
  const ctx = await requireTenant();
  return ok(await listProjects(ctx, { status: req.nextUrl.searchParams.get("status") ?? undefined }));
});

/** POST /api/projects — proje oluştur (project:create). */
export const POST = route(async (req) => {
  const ctx = await requireTenant("project:create");
  rateLimit(`write:${ctx.userId}`, 120);
  return ok(await createProject(ctx, await parseBody(req, projectSchema)), { status: 201 });
});
