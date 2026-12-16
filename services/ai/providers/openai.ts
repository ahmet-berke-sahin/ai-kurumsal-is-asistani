import "server-only";
import { errorFromStatus, networkError, parseRetryAfter, REQUEST_TIMEOUT_MS, type AIProvider, type GenerateRequest, type GenerateResult } from "../types";

/** OpenAI Chat Completions adaptörü. API anahtarı yalnızca sunucuda kullanılır. */
export class OpenAIProvider implements AIProvider {
  readonly name = "openai";

  constructor(
    private readonly apiKey: string,
    readonly model: string,
    private readonly baseUrl = "https://api.openai.com/v1",
  ) {}

  async generate(req: GenerateRequest): Promise<GenerateResult> {
    // Akıl yürütme modelleri (o-serisi, gpt-5) temperature parametresini kabul etmez.
    const supportsTemperature = !/^(o\d|gpt-5)/.test(this.model);
    const body = {
      model: this.model,
      messages: [{ role: "system", content: req.system }, ...req.messages],
      max_completion_tokens: req.maxTokens,
      ...(supportsTemperature && req.temperature !== undefined ? { temperature: req.temperature } : {}),
      ...(req.json ? { response_format: { type: "json_object" } } : {}),
    };

    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${this.apiKey}` },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (err) {
      throw networkError(err);
    }

    if (!res.ok) {
      const err = (await res.json().catch(() => null)) as { error?: { code?: string; type?: string } } | null;
      // 429 + insufficient_quota → ödeme/kota sorunu: tekrar denemek anlamsız.
      const quota = err?.error?.code === "insufficient_quota" || err?.error?.type === "insufficient_quota";
      throw errorFromStatus(res.status, parseRetryAfter(res.headers.get("retry-after")), quota);
    }

    const data = (await res.json()) as {
      choices?: { message?: { content?: string | null } }[];
      usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
    };
    const prompt = data.usage?.prompt_tokens ?? 0;
    const completion = data.usage?.completion_tokens ?? 0;
    return {
      text: data.choices?.[0]?.message?.content ?? "",
      usage: { promptTokens: prompt, completionTokens: completion, totalTokens: data.usage?.total_tokens ?? prompt + completion },
    };
  }
}
