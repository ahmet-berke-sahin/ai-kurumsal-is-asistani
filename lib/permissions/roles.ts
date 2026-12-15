/**
 * Rol tabanlı yetkilendirme (RBAC).
 *
 * Yetkiler tek bir matriste tanımlanır. Hem API (backend) hem arayüz aynı
 * fonksiyonu (`can`) kullanır; arayüzdeki kontrol yalnızca görünüm içindir,
 * asıl güvenlik backend'deki `requirePermission` çağrılarıdır.
 *
 * Bu dosya sunucu-özel kod içermez; istemci bileşenlerinde de kullanılabilir.
 */

export const ROLES = ["ADMIN", "MANAGER", "EMPLOYEE"] as const;
export type Role = (typeof ROLES)[number];

export const PERMISSIONS = [
  // Şirket
  "company:read",
  "company:update",
  "company:delete",
  // Çalışanlar
  "member:read",
  "member:invite",
  "member:update-role",
  "member:disable",
  // Ekipler
  "team:manage",
  // Projeler
  "project:read-all",
  "project:create",
  "project:update-any",
  // Görevler
  "task:create",
  "task:assign",
  "task:read-team",
  // Raporlar
  "report:own",
  "report:team",
  "report:company",
  // Yapay zekâ
  "ai:use",
  "ai:budget-manage",
  "ai:usage-read",
  // Denetim
  "audit:read",
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const EMPLOYEE_PERMISSIONS: Permission[] = [
  "company:read",
  "member:read",
  "task:create",
  "report:own",
  "ai:use",
];

const MANAGER_PERMISSIONS: Permission[] = [
  ...EMPLOYEE_PERMISSIONS,
  "project:create",
  "task:assign",
  "task:read-team",
  "report:team",
];

const ADMIN_PERMISSIONS: Permission[] = [...PERMISSIONS];

const ROLE_PERMISSIONS: Record<Role, ReadonlySet<Permission>> = {
  ADMIN: new Set(ADMIN_PERMISSIONS),
  MANAGER: new Set(MANAGER_PERMISSIONS),
  EMPLOYEE: new Set(EMPLOYEE_PERMISSIONS),
};

export function can(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].has(permission);
}

export function permissionsOf(role: Role): Permission[] {
  return [...ROLE_PERMISSIONS[role]];
}

/** Rol hiyerarşisi: bir yönetici yalnızca kendinden düşük rolleri yönetebilir. */
const ROLE_RANK: Record<Role, number> = { EMPLOYEE: 1, MANAGER: 2, ADMIN: 3 };

export function outranksOrEquals(a: Role, b: Role): boolean {
  return ROLE_RANK[a] >= ROLE_RANK[b];
}

export const ROLE_LABELS: Record<Role, string> = {
  ADMIN: "Yönetici (Admin)",
  MANAGER: "Ekip Yöneticisi",
  EMPLOYEE: "Çalışan",
};
