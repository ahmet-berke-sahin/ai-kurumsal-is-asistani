import type { CompanyRole } from "@/lib/generated/prisma/client";

/**
 * Paylaşımlı demo hesapları. Hem seed betiği (Node/tsx) hem uygulama tarafından kullanılır;
 * bu yüzden "server-only" içe aktarmaz. Parola gizli değildir: README'de ve demo giriş
 * düğmelerinde açıkça kullanılır. Bu hesaplar gerçek kullanıcı verisi taşımaz.
 */
export const DEMO_PASSWORD = "Demo1234!";
export const DEMO_COMPANY_SLUG = "nova-teknoloji-demo";

export type DemoRoleKey = "admin" | "manager" | "employee";

export const DEMO_USERS: { key: string; name: string; email: string; jobTitle: string; role: CompanyRole; teamLead?: boolean }[] = [
  { key: "selin", name: "Selin Arslan", email: "selin@nova.test", jobTitle: "İnsan Kaynakları Uzmanı", role: "ADMIN" },
  { key: "mert", name: "Mert Kaya", email: "mert@nova.test", jobTitle: "Proje Yöneticisi", role: "MANAGER", teamLead: true },
  { key: "burak", name: "Burak Demir", email: "burak@nova.test", jobTitle: "Yazılım Geliştirici", role: "EMPLOYEE" },
  { key: "zeynep", name: "Zeynep Çelik", email: "zeynep@nova.test", jobTitle: "UI/UX Tasarımcısı", role: "EMPLOYEE" },
];

/** "Demo olarak dene" düğmelerinin hangi hesapla giriş yaptığı. */
export const DEMO_LOGINS: Record<DemoRoleKey, { email: string; label: string; description: string }> = {
  admin: { email: "selin@nova.test", label: "Yönetici (Admin)", description: "Şirket paneli, çalışanlar, ekipler, denetim kaydı, AI maliyetleri" },
  manager: { email: "mert@nova.test", label: "Ekip Yöneticisi", description: "Projeler, ekip ve çalışan raporları, görev atama" },
  employee: { email: "burak@nova.test", label: "Çalışan", description: "İş kayıtları, görevler, AI asistanı, kişisel raporlar" },
};

/**
 * Herkese açık demoda (DEMO_MODE) demo şirketinin AI limitleri. Tüm ziyaretçiler aynı demo
 * hesaplarını paylaştığı için limit "hesap başına"dır; ücretsiz sağlayıcı kotasını tek bir
 * ziyaretçinin bitirmesini önler. Gemini fiyatı tanımlı olmadığında bütçe değil bu sayılar korur.
 */
export const DEMO_AI_LIMITS = {
  monthlyBudgetUsd: 5,
  perUserDailyRequests: 25,
  perUserDailyTokens: 60_000,
} as const;
