import "server-only";
import { GeminiProvider } from "./providers/gemini";
import { MockProvider } from "./providers/mock";
import { OpenAIProvider } from "./providers/openai";
import type { AIProvider } from "./types";

/**
 * Etkin AI sağlayıcısını ortam değişkenlerinden seçer.
 *  AI_PROVIDER=openai | gemini | mock (mock yalnızca production DIŞINDA)
 * Anahtar yoksa null döner → AI özellikleri "yapılandırılmadı" durumuna geçer,
 * uygulamanın geri kalanı etkilenmez.
 */
let override: AIProvider | null | undefined;

export function getProvider(): AIProvider | null {
  if (override !== undefined) return override;
  const name = (process.env.AI_PROVIDER ?? "openai").trim().toLowerCase();
  if (name === "openai") {
    const key = process.env.OPENAI_API_KEY?.trim();
    return key ? new OpenAIProvider(key, process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini") : null;
  }
  if (name === "gemini") {
    const key = process.env.GEMINI_API_KEY?.trim();
    const thinking = process.env.GEMINI_THINKING_LEVEL;
    return key
      ? new GeminiProvider(key, process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash", thinking === undefined ? "low" : thinking.trim() || null)
      : null;
  }
  if (name === "mock" && process.env.NODE_ENV !== "production") return new MockProvider();
  return null;
}

/** Yalnızca testler: sağlayıcıyı değiştirir (undefined → ortam değişkenlerine dön). */
export function setProviderForTests(p: AIProvider | null | undefined) {
  if (process.env.NODE_ENV !== "test") throw new Error("setProviderForTests yalnızca testlerde kullanılabilir.");
  override = p;
}

export type AIStatus = { configured: boolean; provider: string | null; model: string | null; demo: boolean };

/** İstemciye gönderilebilecek güvenli durum bilgisi (anahtar içermez). */
export function aiStatus(): AIStatus {
  const p = getProvider();
  return { configured: Boolean(p), provider: p?.name ?? null, model: p?.model ?? null, demo: Boolean(p?.demo) };
}
