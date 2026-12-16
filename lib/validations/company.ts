import { z } from "zod";
import { emailField } from "@/lib/validations/common";
import { ROLES } from "@/lib/permissions/roles";

const trimmed = (min: number, max: number, label: string) =>
  z
    .string({ error: `${label} gerekli.` })
    .trim()
    .min(min, `${label} en az ${min} karakter olmalı.`)
    .max(max, `${label} en fazla ${max} karakter olabilir.`);

export const createCompanySchema = z.object({
  name: trimmed(2, 80, "Şirket adı"),
  description: z.string().trim().max(500, "Açıklama en fazla 500 karakter olabilir.").optional(),
});
export type CreateCompanyInput = z.infer<typeof createCompanySchema>;

export const switchCompanySchema = z.object({
  companyId: z.string().min(1).max(64),
});

export const roleSchema = z.enum(ROLES, { error: "Geçersiz rol." });

export const createInvitationSchema = z.object({
  email: emailField,
  role: roleSchema.default("EMPLOYEE"),
});
export type CreateInvitationInput = z.input<typeof createInvitationSchema>;

const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} en fazla ${max} karakter olabilir.`)
    .transform((v) => v || null)
    .nullable()
    .optional();

export const updateMemberSchema = z
  .object({
    role: roleSchema.optional(),
    status: z.enum(["ACTIVE", "DISABLED"]).optional(),
    jobTitle: optionalText(80, "Unvan"),
  })
  .refine((v) => v.role !== undefined || v.status !== undefined || v.jobTitle !== undefined, {
    message: "Güncellenecek en az bir alan gönderin.",
  });
export type UpdateMemberInput = z.infer<typeof updateMemberSchema>;

/** Davet token'ı: base64url, 43 karakter (32 bayt). */
export const invitationTokenSchema = z
  .string()
  .regex(/^[A-Za-z0-9_-]{32,64}$/, "Geçersiz davet bağlantısı.");

// ---------------------------------------------------------------------------
// Şirket ayarları
// ---------------------------------------------------------------------------

export const updateCompanySchema = z
  .object({
    name: trimmed(2, 80, "Şirket adı").optional(),
    description: optionalText(500, "Açıklama"),
  })
  .refine((v) => v.name !== undefined || v.description !== undefined, {
    message: "Güncellenecek en az bir alan gönderin.",
  });
export type UpdateCompanyInput = z.infer<typeof updateCompanySchema>;

/** Şirket logosu: tarayıcıda 128×128'e küçültülmüş data URL. Sunucuda biçim ve boyut yeniden doğrulanır. */
export const MAX_LOGO_BYTES = 100 * 1024;
export const logoSchema = z.object({
  dataUrl: z
    .string()
    .regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/, "Desteklenmeyen görsel biçimi (PNG, JPEG veya WebP).")
    .refine((v) => Math.floor(((v.length - v.indexOf(",") - 1) * 3) / 4) <= MAX_LOGO_BYTES, {
      message: "Logo en fazla 100 KB olabilir.",
    }),
});

// ---------------------------------------------------------------------------
// Ekipler
// ---------------------------------------------------------------------------

export const createTeamSchema = z.object({
  name: trimmed(2, 60, "Ekip adı"),
  description: optionalText(300, "Açıklama"),
});
export type CreateTeamInput = z.infer<typeof createTeamSchema>;

export const updateTeamSchema = z
  .object({
    name: trimmed(2, 60, "Ekip adı").optional(),
    description: optionalText(300, "Açıklama"),
  })
  .refine((v) => v.name !== undefined || v.description !== undefined, {
    message: "Güncellenecek en az bir alan gönderin.",
  });
export type UpdateTeamInput = z.infer<typeof updateTeamSchema>;

export const addTeamMemberSchema = z.object({
  memberId: z.string({ error: "Çalışan seçin." }).trim().min(1, "Çalışan seçin.").max(64),
  isLead: z.boolean().default(false),
});
export type AddTeamMemberInput = z.infer<typeof addTeamMemberSchema>;

export const updateTeamMemberSchema = z.object({ isLead: z.boolean() });
