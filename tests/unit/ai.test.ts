import { describe, expect, it } from "vitest";
import { assistantAnswerSchema, workAnalysisSchema } from "@/lib/validations/ai";
import { reportRequestSchema } from "@/lib/validations/report";
import { normalizeCitations } from "@/services/ai/citations";
import { detectRange, keywords } from "@/services/ai/context";
import { parseModelJson } from "@/services/ai/payload";
import { withRetry } from "@/services/ai/retry";
import { errorFromStatus, parseRetryAfter, ProviderError } from "@/services/ai/types";

const NOW = new Date("2026-12-16T09:00:00Z"); // Çarşamba, İstanbul 12:00
const noSleep = async () => {};

describe("Kaynak referansları", () => {
  const valid = new Set(["K1", "K2", "K3"]);
  it("virgüllü ve noktalı virgüllü grupları tek tek referansa çevirir", () => {
    expect(normalizeCitations("Bitti [K1, K2] ve [K3; K1].", valid)).toEqual({ text: "Bitti [K1][K2] ve [K3][K1].", cited: ["K1", "K2", "K3"] });
  });
  it("uydurma referansları siler, tamamen geçersiz parantezi kaldırır", () => {
    expect(normalizeCitations("A [K9]. B [K2, K9].", valid)).toEqual({ text: "A. B [K2].", cited: ["K2"] });
  });
  it("referans olmayan köşeli parantezlere dokunmaz", () => {
    expect(normalizeCitations("Liste [taslak] ve [K1]", valid).text).toBe("Liste [taslak] ve [K1]");
  });
});

describe("Türkçe tarih ifadeleri", () => {
  it("bu hafta / geçen hafta Pazartesi'den başlar (İstanbul)", () => {
    expect(detectRange("Bu hafta neler yaptım?", NOW)).toMatchObject({ from: "2026-12-13T21:00:00.000Z", to: "2026-12-20T21:00:00.000Z", label: "Bu hafta" });
    expect(detectRange("geçen hafta tamamladıklarım", NOW)).toMatchObject({ from: "2026-12-06T21:00:00.000Z", to: "2026-12-13T21:00:00.000Z" });
  });

  it("bu ay, geçen ay, son N gün, yarın", () => {
    expect(detectRange("Bu ay kaç proje?", NOW)?.from).toBe("2026-11-30T21:00:00.000Z");
    expect(detectRange("Geçen ayki çalışmalarım", NOW)).toMatchObject({ from: "2026-10-31T21:00:00.000Z", to: "2026-11-30T21:00:00.000Z" });
    expect(detectRange("Son 30 günde hangi projeler", NOW)?.label).toBe("Son 30 gün");
    expect(detectRange("Yarın ne yapmalıyım", NOW)).toMatchObject({ from: "2026-12-16T21:00:00.000Z", label: "Yarın" });
    expect(detectRange("ABC projesinde ne kaldı", NOW)).toBeNull();
  });

  it("anahtar kelimeler soru kalıplarını içermez", () => {
    expect(keywords("ABC projesinde hangi görevler bekliyor?")).toEqual(["abc", "bekliyor"]);
  });
});

describe("Yeniden deneme", () => {
  it("Retry-After başlığına uyar (en fazla 10 sn)", async () => {
    const waits: number[] = [];
    let n = 0;
    await withRetry(
      async () => {
        if (++n === 1) throw new ProviderError("rate_limit", 429, 60_000);
        if (n === 2) throw new ProviderError("rate_limit", 429, 2_000);
        return "ok";
      },
      { sleep: async (ms) => void waits.push(ms) },
    );
    expect(waits).toEqual([10_000, 2_000]);
  });

  it("jitter: bekleme 0 ile üstel sınır arasındadır", async () => {
    const waits: number[] = [];
    await expect(
      withRetry(async () => { throw new ProviderError("unavailable", 503); }, { sleep: async (ms) => void waits.push(ms), random: () => 0.5 }),
    ).rejects.toBeInstanceOf(ProviderError);
    expect(waits).toEqual([250, 500]);
  });

  it("kalıcı hatalar tekrar denenmez", async () => {
    let n = 0;
    await expect(withRetry(async () => { n++; throw new ProviderError("auth", 401); }, { sleep: noSleep })).rejects.toBeInstanceOf(ProviderError);
    expect(n).toBe(1);
  });

  it("HTTP durumları doğru sınıflandırılır", () => {
    expect(errorFromStatus(429).kind).toBe("rate_limit");
    expect(errorFromStatus(429, undefined, true).kind).toBe("quota");
    expect(errorFromStatus(503).retryable).toBe(true);
    expect(errorFromStatus(401).retryable).toBe(false);
    expect(errorFromStatus(400).kind).toBe("bad_request");
    expect(parseRetryAfter("3")).toBe(3000);
  });
});

describe("AI çıktı doğrulama", () => {
  it("```json çitleri temizlenir", () => {
    expect(parseModelJson('```json\n{"a":1}\n```')).toEqual({ a: 1 });
  });

  it("eksik alanlar güvenli varsayılanlara düşer", () => {
    expect(workAnalysisSchema.parse({})).toMatchObject({ title: null, completedItems: [], suggestedTasks: [], priority: null });
  });

  it("boş asistan cevabı reddedilir", () => {
    expect(assistantAnswerSchema.safeParse({ answer: "", sources: [] }).success).toBe(false);
  });

  it("rapor aralığı ve proje zorunluluğu doğrulanır", () => {
    expect(reportRequestSchema.safeParse({ type: "WEEKLY", from: "2026-12-10", to: "2026-12-01" }).success).toBe(false);
    expect(reportRequestSchema.safeParse({ type: "PROJECT", from: "2026-12-01", to: "2026-12-10" }).success).toBe(false);
    expect(reportRequestSchema.safeParse({ type: "MONTHLY", from: "2026-01-01", to: "2026-12-31" }).success).toBe(false);
    expect(reportRequestSchema.safeParse({ type: "DAILY", from: "2026-12-16", to: "2026-12-16" }).success).toBe(true);
  });
});
