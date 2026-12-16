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
        ? setupHint()
        : "Yapay zekâ henüz yapılandırılmadı. Yöneticinizle iletişime geçin.",
    };
  }
  const budget = await prisma.aIUsageBudget.findUnique({ where: { companyId: actor.companyId }, select: { aiEnabled: true } });
  if (budget && !budget.aiEnabled) return { available: false, demo: Boolean(provider.demo), reason: "Yapay zekâ özellikleri şirketiniz için kapatılmış." };
  return { available: true, demo: Boolean(provider.demo), reason: null };
}

/** Yöneticiye gösterilen kurulum ipucu: seçili sağlayıcının hangi anahtarı beklediğini söyler (anahtar değeri içermez). */
function setupHint(): string {
  const name = (process.env.AI_PROVIDER ?? "openai").trim().toLowerCase();
  if (name === "gemini") return 'Yapay zekâ yapılandırılmadı: sunucudaki .env dosyasında AI_PROVIDER="gemini" seçili, GEMINI_API_KEY değerini ekleyin.';
  if (name === "openai") return 'Yapay zekâ yapılandırılmadı: sunucudaki .env dosyasında AI_PROVIDER="openai" seçili, OPENAI_API_KEY değerini ekleyin (veya AI_PROVIDER="gemini" ile Gemini kullanın).';
  return 'Yapay zekâ yapılandırılmadı: .env dosyasında AI_PROVIDER değeri "openai" veya "gemini" olmalı ve ilgili anahtar eklenmeli.';
}
