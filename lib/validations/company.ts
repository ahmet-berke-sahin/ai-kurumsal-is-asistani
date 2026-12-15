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

export const updateMemberSchema = z
  .object({
    role: roleSchema.optional(),
    status: z.enum(["ACTIVE", "DISABLED"]).optional(),
  })
  .refine((v) => v.role !== undefined || v.status !== undefined, {
    message: "Güncellenecek en az bir alan gönderin.",
  });
export type UpdateMemberInput = z.infer<typeof updateMemberSchema>;

/** Davet token'ı: base64url, 43 karakter (32 bayt). */
export const invitationTokenSchema = z
  .string()
  .regex(/^[A-Za-z0-9_-]{32,64}$/, "Geçersiz davet bağlantısı.");
