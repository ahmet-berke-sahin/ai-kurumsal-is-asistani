import { ok, parseBody, rateLimit, route } from "@/lib/api/handler";
import { workAnalysisRequest } from "@/lib/validations/ai";
import { requireTenant } from "@/lib/tenant/context";
import { analyzeWork } from "@/services/ai/work-analyzer";

/** POST /api/ai/work-analysis — iş metnini analiz eder; sonuç yalnızca öneridir, hiçbir şey kaydedilmez. */
export const POST = route(async (req) => {
  const ctx = await requireTenant("ai:use");
  rateLimit(`ai:${ctx.userId}`, 20);
  return ok(await analyzeWork(ctx, await parseBody(req, workAnalysisRequest)));
});
