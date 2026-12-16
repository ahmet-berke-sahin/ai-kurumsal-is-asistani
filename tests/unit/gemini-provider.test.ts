import { afterEach, describe, expect, it, vi } from "vitest";
import { GeminiProvider } from "@/services/ai/providers/gemini";
import type { GenerateRequest } from "@/services/ai/types";

/** Gemini adaptörü: istek biçimi ve token sayımı (ağ çağrısı yapılmaz, fetch taklit edilir). */
function stubFetch(body: unknown, status = 200) {
  const fn = vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));
  vi.stubGlobal("fetch", fn);
  return fn;
}

const ok = {
  candidates: [{ content: { parts: [{ text: '{"answer":"tamam"}' }] } }],
  usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 80, thoughtsTokenCount: 140, totalTokenCount: 320 },
};
const req: GenerateRequest = { operation: "ASSISTANT_CHAT", system: "s", messages: [{ role: "user", content: "x" }], maxTokens: 500, json: true };

afterEach(() => vi.unstubAllGlobals());

describe("Gemini adaptörü", () => {
  it("anahtarı başlıkta gönderir, düşünme seviyesini ekler, düşünme tokenlerini çıktıya sayar", async () => {
    const fetchMock = stubFetch(ok);
    const res = await new GeminiProvider("gizli-anahtar", "gemini-3.5-flash").generate(req);

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain("/models/gemini-3.5-flash:generateContent");
    expect(url).not.toContain("gizli-anahtar");
    expect((init.headers as Record<string, string>)["x-goog-api-key"]).toBe("gizli-anahtar");
    const body = JSON.parse(init.body as string);
    expect(body.generationConfig).toMatchObject({ responseMimeType: "application/json", thinkingConfig: { thinkingLevel: "low" } });

    expect(res.text).toBe('{"answer":"tamam"}');
    expect(res.usage).toEqual({ promptTokens: 100, completionTokens: 220, totalTokens: 320 });
  });

  it("düşünme seviyesi boşsa thinkingConfig gönderilmez", async () => {
    const fetchMock = stubFetch(ok);
    await new GeminiProvider("k", "eski-model", null).generate(req);
    const body = JSON.parse((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(body.generationConfig.thinkingConfig).toBeUndefined();
  });

  it("503 yoğunluk hatası tekrar denenebilir olarak sınıflandırılır", async () => {
    stubFetch({ error: { status: "UNAVAILABLE", message: "high demand" } }, 503);
    await expect(new GeminiProvider("k", "m").generate(req)).rejects.toMatchObject({ kind: "unavailable" });
  });
});
