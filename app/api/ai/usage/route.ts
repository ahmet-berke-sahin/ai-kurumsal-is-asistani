import type { NextRequest } from "next/server";
import { ok, route } from "@/lib/api/handler";
import { requireTenant } from "@/lib/tenant/context";
import { monthKeySchema } from "@/lib/validations/ai-admin";
import { aiUsageOverview } from "@/services/ai/usage.service";

/** GET /api/ai/usage?ay=YYYY-MM — şirketin AI kullanımı ve tahmini maliyeti (ADMIN). İçerik yok, yalnızca sayılar. */
export const GET = route(async (req: NextRequest) => {
  const ctx = await requireTenant("ai:usage-read");
  const month = monthKeySchema.safeParse(req.nextUrl.searchParams.get("ay"));
  return ok(await aiUsageOverview(ctx, month.success ? month.data : null));
});
