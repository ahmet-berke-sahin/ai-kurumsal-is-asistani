import { z } from "zod";

/** AI bütçesi ve model fiyatları (yönetici formları + API). İstemci ve sunucu aynı şemaları kullanır. */

const maxDecimals = (n: number) => (v: number) => Number.isFinite(v) && Math.abs(v * 10 ** n - Math.round(v * 10 ** n)) < 1e-6;

export const AI_PROVIDERS = ["openai", "gemini"] as const;
export const AI_PROVIDER_LABELS: Record<(typeof AI_PROVIDERS)[number], string> = { openai: "OpenAI", gemini: "Google Gemini" };

export const aiBudgetSchema = z
  .object({
    aiEnabled: z.boolean().optional(),
    monthlyBudgetUsd: z
      .number({ error: "Bütçe bir sayı olmalı." })
      .min(1, "Aylık bütçe en az 1 USD olmalı.")
      .max(100_000, "Aylık bütçe en fazla 100.000 USD olabilir.")
      .refine(maxDecimals(2), "En fazla 2 ondalık basamak girin.")
      .optional(),
    perUserDailyRequests: z
      .number({ error: "Bir sayı girin." })
      .int("Tam sayı girin.")
      .min(1, "En az 1 olmalı.")
      .max(10_000, "En fazla 10.000 olabilir.")
      .optional(),
    perUserDailyTokens: z
      .number({ error: "Bir sayı girin." })
      .int("Tam sayı girin.")
      .min(1_000, "En az 1.000 token olmalı.")
      .max(10_000_000, "En fazla 10.000.000 token olabilir.")
      .optional(),
    alertThresholdPercent: z
      .number({ error: "Bir sayı girin." })
      .int("Tam sayı girin.")
      .min(10, "Uyarı eşiği en az %10 olmalı.")
      .max(100, "Uyarı eşiği en fazla %100 olabilir.")
      .optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), { message: "Değiştirilecek bir ayar gönderin." });
export type AIBudgetInput = z.output<typeof aiBudgetSchema>;

const price = z
  .number({ error: "Fiyat bir sayı olmalı." })
  .min(0, "Fiyat negatif olamaz.")
  .max(1_000, "Fiyat en fazla 1.000 USD olabilir.")
  .refine(maxDecimals(4), "En fazla 4 ondalık basamak girin.");

export const modelPriceSchema = z.object({
  provider: z.enum(AI_PROVIDERS, { error: "Geçersiz sağlayıcı." }),
  model: z
    .string()
    .trim()
    .min(2, "Model adını girin.")
    .max(100, "Model adı en fazla 100 karakter olabilir.")
    .regex(/^[A-Za-z0-9][A-Za-z0-9._:\-/]*$/, "Model adı yalnızca harf, rakam ve . _ : - / içerebilir."),
  inputPricePer1MUsd: price,
  outputPricePer1MUsd: price,
  /** "YYYY-MM-DD" (İstanbul). Bu günden itibaren geçerli; gelecekte olamaz. */
  effectiveFrom: z.iso.date({ error: "Geçerli bir tarih girin." }),
});
export type ModelPriceInput = z.output<typeof modelPriceSchema>;

/** "YYYY-MM" ay anahtarı (kullanım raporu filtresi). */
export const monthKeySchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Geçersiz ay.");
