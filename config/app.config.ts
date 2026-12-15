/**
 * Merkezi uygulama / marka yapılandırması.
 *
 * Ürünün kalıcı adı henüz belirlenmedi. Uygulama adı, kısa açıklama,
 * logo ve marka renkleri YALNIZCA bu dosyada tutulur. Kodun geri kalanı
 * marka adını sabit metin olarak içermez; her zaman `appConfig` üzerinden okur.
 * İsim belirlendiğinde yalnızca bu dosyanın güncellenmesi yeterlidir.
 */
export const appConfig = {
  /** Geçici çalışma adı. */
  name: process.env.NEXT_PUBLIC_APP_NAME ?? "Project AI Assistant",
  /** Logo yerine kullanılan kısa monogram (kalıcı logo henüz yok). */
  monogram: "PA",
  description:
    "Çalışanların günlük işlerini, projelerini, toplantılarını ve notlarını tek platformda toplayan yapay zekâ destekli kurumsal iş asistanı.",
  /** Kalıcı logo/favicon henüz oluşturulmadı; belirlendiğinde buraya yol eklenecek. */
  logoUrl: null as string | null,
  faviconUrl: null as string | null,
  locale: "tr-TR",
  /** Tarih hesaplamalarında ("bugün", "bu hafta") kullanılan saat dilimi. */
  timeZone: "Europe/Istanbul",
  /** Marka renkleri — globals.css içindeki tema değişkenleriyle eşleşir. */
  brandColors: {
    navy: "#0f1b33",
    anthracite: "#1f2430",
    accent: "#4f6bed",
  },
} as const;

export type AppConfig = typeof appConfig;
