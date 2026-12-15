import { z } from "zod";
import { emailField } from "@/lib/validations/common";

/** Arayüz formlarında kullanılan doğrulamalar (sunucu tarafında Better Auth ayrıca doğrular). */
export const signInSchema = z.object({
  email: emailField,
  password: z.string().min(1, "Parola gerekli."),
});

export const signUpSchema = z
  .object({
    name: z.string().trim().min(2, "Ad soyad en az 2 karakter olmalı.").max(80),
    email: emailField,
    password: z
      .string()
      .min(8, "Parola en az 8 karakter olmalı.")
      .max(128, "Parola en fazla 128 karakter olabilir.")
      .regex(/[A-Za-zÇĞİÖŞÜçğıöşü]/, "Parola en az bir harf içermeli.")
      .regex(/\d/, "Parola en az bir rakam içermeli."),
    passwordConfirm: z.string(),
  })
  .refine((v) => v.password === v.passwordConfirm, {
    message: "Parolalar eşleşmiyor.",
    path: ["passwordConfirm"],
  });

/**
 * Giriş sonrası yönlendirme hedefi. Açık yönlendirme (open redirect)
 * saldırılarını önlemek için yalnızca uygulama içi göreli yollar kabul edilir.
 */
export function safeRedirectPath(value: string | null | undefined, fallback = "/genel-bakis"): string {
  if (!value) return fallback;
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return fallback;
  if (value.startsWith("/api/")) return fallback;
  return value;
}
