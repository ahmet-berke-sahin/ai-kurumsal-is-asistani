/** AI kullanım ekranlarının Türkçe etiketleri. Sunucu ve istemcide kullanılabilir. */

export const AI_OPERATION_LABELS: Record<string, string> = {
  WORK_ANALYZE: "İş kaydı analizi",
  ASSISTANT_CHAT: "AI asistanı",
  REPORT_GENERATE: "Rapor yorumu",
  MEETING_SUMMARY: "Toplantı özeti",
  DAILY_INSIGHT: "Günlük değerlendirme",
};

/** Hata/engel kodları: runAI (engeller) ve sağlayıcı hata türleri (services/ai/types.ts). */
export const AI_ERROR_LABELS: Record<string, { label: string; hint: string }> = {
  disabled: { label: "AI kapalı", hint: "Şirket ayarlarında yapay zekâ kapatılmış." },
  user_daily_limit: { label: "Günlük limit", hint: "Kullanıcı günlük istek veya token limitine ulaştı." },
  monthly_budget: { label: "Bütçe doldu", hint: "Şirketin aylık tahmini bütçesi doldu." },
  rate_limit: { label: "Hız sınırı", hint: "Sağlayıcı çok fazla istek nedeniyle geçici olarak reddetti (429)." },
  unavailable: { label: "Servis yoğun", hint: "Sağlayıcı geçici olarak yanıt veremedi (5xx) veya ağ bağlantısı kurulamadı." },
  timeout: { label: "Zaman aşımı", hint: "Sağlayıcı süresinde yanıt vermedi." },
  quota: { label: "Kota / ödeme", hint: "Sağlayıcı hesabının kotası veya ödemesi sorunlu. Sağlayıcı panelini kontrol edin." },
  auth: { label: "Anahtar hatası", hint: "API anahtarı geçersiz veya yetkisiz. Sunucudaki .env dosyasını kontrol edin." },
  bad_request: { label: "Geçersiz istek", hint: "Sağlayıcı isteği reddetti (ör. model adı geçersiz veya kapatılmış)." },
  invalid_output: { label: "Geçersiz yanıt", hint: "Model beklenen biçimde yanıt üretmedi; harcanan token yine sayıldı." },
  unknown: { label: "Bilinmeyen hata", hint: "Beklenmeyen bir hata oluştu." },
};

export function aiErrorLabel(code: string | null | undefined) {
  return AI_ERROR_LABELS[code ?? "unknown"] ?? { label: code ?? "Bilinmeyen", hint: "" };
}
