import { prisma } from "@/lib/db/prisma";
import { AppError } from "@/lib/errors";
import { isDemoMode } from "@/lib/demo/guard";
import { seedDemo } from "@/prisma/seed-demo";

/**
 * Demo şirketini baştan kurar (gece sıfırlaması). Yalnızca DEMO_MODE açıkken çalışır:
 * gerçek bir kurulumda yanlışlıkla çağrılsa bile demo hesapları ve şirketi oluşturulmaz.
 * Silinen yalnızca `isDemo` işaretli demo şirketidir.
 */
export async function resetDemo(now = new Date()) {
  if (!isDemoMode()) {
    throw new AppError("NOT_CONFIGURED", "Demo sıfırlaması yalnızca demo ortamında (DEMO_MODE) çalışır.");
  }
  const started = Date.now();
  const result = await seedDemo(prisma, { publicDemo: true, now });
  return { ...result, durationMs: Date.now() - started };
}
