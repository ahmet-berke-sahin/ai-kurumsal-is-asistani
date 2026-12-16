import type { Permission, Role } from "@/lib/permissions/roles";

/** Yetkilerin Türkçe açıklamaları (Roller ve izinler sayfası). İstemcide de kullanılabilir. */
export const PERMISSION_GROUPS: { title: string; items: { key: Permission; label: string }[] }[] = [
  {
    title: "Şirket",
    items: [
      { key: "company:read", label: "Şirket bilgilerini görüntüleme" },
      { key: "company:update", label: "Şirket bilgilerini ve ayarlarını düzenleme" },
      { key: "company:delete", label: "Şirketi silme" },
    ],
  },
  {
    title: "Çalışanlar ve ekipler",
    items: [
      { key: "member:read", label: "Çalışan listesini görüntüleme" },
      { key: "member:invite", label: "Çalışan davet etme" },
      { key: "member:update-role", label: "Rol ve unvan değiştirme" },
      { key: "member:disable", label: "Çalışanı devre dışı bırakma" },
      { key: "team:manage", label: "Ekip oluşturma ve düzenleme" },
    ],
  },
  {
    title: "Projeler ve görevler",
    items: [
      { key: "project:read-all", label: "Şirketin tüm projelerini görüntüleme" },
      { key: "project:create", label: "Proje oluşturma" },
      { key: "project:update-any", label: "Herhangi bir projeyi düzenleme" },
      { key: "task:create", label: "Görev oluşturma" },
      { key: "task:assign", label: "Başkasına görev atama" },
      { key: "task:read-team", label: "Lideri olduğu ekibin görevlerini görüntüleme" },
    ],
  },
  {
    title: "Raporlar",
    items: [
      { key: "report:own", label: "Kendi raporlarını oluşturma" },
      { key: "report:team", label: "Çalışan ve ekip raporu oluşturma" },
      { key: "report:company", label: "Şirket genel raporu oluşturma" },
    ],
  },
  {
    title: "Yapay zekâ ve denetim",
    items: [
      { key: "ai:use", label: "AI asistanını ve analizleri kullanma" },
      { key: "ai:budget-manage", label: "AI bütçesini ve limitlerini belirleme" },
      { key: "ai:usage-read", label: "AI kullanım istatistiklerini görüntüleme" },
      { key: "audit:read", label: "Denetim kaydını görüntüleme" },
    ],
  },
];

export const ROLE_DESCRIPTIONS: Record<Role, string> = {
  ADMIN: "Şirketi yönetir: çalışanlar, ekipler, ayarlar, AI bütçesi ve şirket raporları.",
  MANAGER: "Lideri olduğu ekibi takip eder, görev atar ve ekip raporları oluşturur.",
  EMPLOYEE: "Kendi işlerini, görevlerini, toplantı notlarını ve raporlarını yönetir.",
};
