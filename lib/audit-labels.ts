/**
 * Denetim kaydı (AuditLog) işlemlerinin Türkçe karşılıkları. İstemcide de kullanılabilir.
 * Listede olmayan bir işlem adı gelirse ham adı gösterilir; kayıt kaybolmaz.
 * Kişisel hesap işlemleri (oturum kapatma vb.) şirkete bağlı değildir ve şirket denetim kaydında görünmez.
 */

export const AUDIT_CATEGORIES = {
  company: "Şirket",
  member: "Çalışanlar",
  invitation: "Davetler",
  team: "Ekipler",
  ai: "Yapay zekâ",
} as const;
export type AuditCategory = keyof typeof AUDIT_CATEGORIES;

export const AUDIT_ACTION_LABELS: Record<string, string> = {
  "company.create": "Şirket oluşturuldu",
  "company.update": "Şirket bilgileri güncellendi",
  "company.logo-update": "Şirket logosu güncellendi",
  "company.logo-remove": "Şirket logosu kaldırıldı",
  "member.role-change": "Rol değiştirildi",
  "member.job-title": "Unvan güncellendi",
  "member.disable": "Çalışan devre dışı bırakıldı",
  "member.enable": "Çalışan yeniden etkinleştirildi",
  "invitation.create": "Davet gönderildi",
  "invitation.revoke": "Davet iptal edildi",
  "invitation.accept": "Davet kabul edildi",
  "team.create": "Ekip oluşturuldu",
  "team.update": "Ekip güncellendi",
  "team.delete": "Ekip silindi",
  "team.member-add": "Ekibe çalışan eklendi",
  "team.member-remove": "Ekipten çalışan çıkarıldı",
  "team.lead-set": "Ekip lideri atandı",
  "team.lead-unset": "Ekip liderliği kaldırıldı",
  "ai.budget-update": "AI bütçe ve limitleri güncellendi",
  "ai.price-set": "AI model fiyatı tanımlandı",
};

export function auditActionLabel(action: string) {
  return AUDIT_ACTION_LABELS[action] ?? action;
}

export function isAuditCategory(value: unknown): value is AuditCategory {
  return typeof value === "string" && value in AUDIT_CATEGORIES;
}
