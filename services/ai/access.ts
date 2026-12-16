import "server-only";
import type { AIAccess } from "@/components/ai/types";
import { prisma } from "@/lib/db/prisma";
import { can } from "@/lib/permissions/roles";
import type { Actor } from "@/services/company.service";
import { getProvider } from "./provider";

/** Sayfaların istemciye aktardığı AI erişim durumu. Asıl kontrol yine her istekte runAI içinde yapılır. */
export async function aiAccess(actor: Actor): Promise<AIAccess> {
  if (!can(actor.role, "ai:use")) return { available: false, demo: false, reason: "Yapay zekâ özelliklerini kullanma yetkiniz yok." };
  const provider = getProvider();
  if (!provider) {
    return {
      available: false,
      demo: false,
      reason: can(actor.role, "ai:budget-manage")
        ? "Yapay zekâ sağlayıcısı yapılandırılmadı: sunucudaki .env dosyasına OPENAI_API_KEY veya GEMINI_API_KEY ekleyin."
        : "Yapay zekâ henüz yapılandırılmadı. Yöneticinizle iletişime geçin.",
    };
  }
  const budget = await prisma.aIUsageBudget.findUnique({ where: { companyId: actor.companyId }, select: { aiEnabled: true } });
  if (budget && !budget.aiEnabled) return { available: false, demo: Boolean(provider.demo), reason: "Yapay zekâ özellikleri şirketiniz için kapatılmış." };
  return { available: true, demo: Boolean(provider.demo), reason: null };
}
