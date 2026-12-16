import "server-only";
import { errorFromStatus, networkError, parseRetryAfter, REQUEST_TIMEOUT_MS, type AIProvider, type GenerateRequest, type GenerateResult } from "../types";

/**
 * Google Gemini (generateContent) adaptörü. API anahtarı başlıkta gönderilir, URL'ye yazılmaz.
 *
 * Gemini 3 modelleri cevaptan önce "düşünme" tokenleri harcar; bunlar çıktı olarak ücretlendirilir
 * ve gecikmeyi artırır. `thinkingLevel` (varsayılan "low") bunu sınırlar; boş bırakılırsa gönderilmez
 * (düşünme desteklemeyen modeller için).
 */
export class GeminiProvider implements AIProvider {
  readonly name = "gemini";

  constructor(
    private readonly apiKey: string,
    readonly model: string,
    private readonly thinkingLevel: string | null = "low",
    private readonly baseUrl = "https://generativelanguage.googleapis.com/v1beta",
  ) {}

  async generate(req: GenerateRequest): Promise<GenerateResult> {
    const body = {
      systemInstruction: { parts: [{ text: req.system }] },
      contents: req.messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
      generationConfig: {
        maxOutputTokens: req.maxTokens,
        ...(req.temperature !== undefined ? { temperature: req.temperature } : {}),
        ...(req.json ? { responseMimeType: "application/json" } : {}),
        ...(this.thinkingLevel ? { thinkingConfig: { thinkingLevel: this.thinkingLevel } } : {}),
      },
    };

    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}/models/${encodeURIComponent(this.model)}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": this.apiKey },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (err) {
      throw networkError(err);
    }

    if (!res.ok) {
      const err = (await res.json().catch(() => null)) as { error?: { status?: string; message?: string } } | null;
      // Faturalandırma kapalı / kota tükendi → tekrar denenmez.
      const quota = err?.error?.status === "FAILED_PRECONDITION" || /billing|quota exceeded for/i.test(err?.error?.message ?? "");
      throw errorFromStatus(res.status, parseRetryAfter(res.headers.get("retry-after")), quota);
    }

    const data = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
      usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number; totalTokenCount?: number };
    };
    const prompt = data.usageMetadata?.promptTokenCount ?? 0;
    // Düşünme tokenleri çıktı olarak ücretlendirilir → maliyet doğru olsun diye çıktıya eklenir.
    const completion = (data.usageMetadata?.candidatesTokenCount ?? 0) + (data.usageMetadata?.thoughtsTokenCount ?? 0);
    return {
      text: (data.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join(""),
      usage: { promptTokens: prompt, completionTokens: completion, totalTokens: data.usageMetadata?.totalTokenCount ?? prompt + completion },
    };
  }
}
