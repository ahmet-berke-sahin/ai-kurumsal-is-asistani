"use client";

import { createAuthClient } from "better-auth/react";

/** Tarayıcı tarafı kimlik doğrulama istemcisi (aynı origin'deki /api/auth uç noktalarını kullanır). */
export const authClient = createAuthClient();

export const { signIn, signUp, signOut, useSession } = authClient;

/** Better Auth hata kodlarını Türkçe mesajlara çevirir. */
export function authErrorMessage(error: { code?: string; message?: string; status?: number } | null | undefined) {
  if (!error) return "Beklenmeyen bir hata oluştu.";
  if (error.status === 429) return "Çok fazla deneme yaptınız. Lütfen bir dakika sonra tekrar deneyin.";
  switch (error.code) {
    case "INVALID_EMAIL_OR_PASSWORD":
      return "E-posta adresi veya parola hatalı.";
    case "USER_ALREADY_EXISTS":
    case "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL":
      return "Bu e-posta adresiyle kayıtlı bir hesap zaten var.";
    case "PASSWORD_TOO_SHORT":
      return "Parola çok kısa.";
    case "PASSWORD_TOO_LONG":
      return "Parola çok uzun.";
    case "INVALID_EMAIL":
      return "Geçerli bir e-posta adresi girin.";
    default:
      return "İşlem tamamlanamadı. Lütfen bilgilerinizi kontrol edip tekrar deneyin.";
  }
}
