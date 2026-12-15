import { z } from "zod";

/**
 * E-posta alanı: önce kırpılır ve küçük harfe çevrilir, SONRA doğrulanır.
 * (Zod 4'te `z.email().trim()` sırası, boşluklu girdiyi doğrulamadan önce reddeder.)
 */
export const emailField = z
  .string({ error: "E-posta gerekli." })
  .trim()
  .toLowerCase()
  .max(254, "E-posta adresi çok uzun.")
  .pipe(z.email("Geçerli bir e-posta adresi girin."));
