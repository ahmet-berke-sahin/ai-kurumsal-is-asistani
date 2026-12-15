import { z } from "zod";

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2, "Ad soyad en az 2 karakter olmalı.").max(80, "Ad soyad en fazla 80 karakter olabilir."),
  jobTitle: z
    .string()
    .trim()
    .max(80, "Unvan en fazla 80 karakter olabilir.")
    .transform((v) => v || null)
    .nullable()
    .optional(),
});
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

/** Profil fotoğrafı: tarayıcıda 256×256'ya küçültülmüş data URL. Sunucuda boyut ve biçim yeniden doğrulanır. */
export const MAX_AVATAR_BYTES = 200 * 1024;
export const avatarSchema = z.object({
  dataUrl: z
    .string()
    .regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/, "Desteklenmeyen görsel biçimi (PNG, JPEG veya WebP).")
    .refine((v) => Math.floor(((v.length - v.indexOf(",") - 1) * 3) / 4) <= MAX_AVATAR_BYTES, {
      message: "Görsel en fazla 200 KB olabilir.",
    }),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Mevcut parolanızı girin."),
    newPassword: z
      .string()
      .min(8, "Yeni parola en az 8 karakter olmalı.")
      .max(128, "Yeni parola en fazla 128 karakter olabilir.")
      .regex(/[A-Za-zÇĞİÖŞÜçğıöşü]/, "Yeni parola en az bir harf içermeli.")
      .regex(/\d/, "Yeni parola en az bir rakam içermeli."),
    newPasswordConfirm: z.string(),
    revokeOtherSessions: z.boolean().default(true),
  })
  .refine((v) => v.newPassword === v.newPasswordConfirm, {
    message: "Parolalar eşleşmiyor.",
    path: ["newPasswordConfirm"],
  })
  .refine((v) => v.newPassword !== v.currentPassword, {
    message: "Yeni parola mevcut paroladan farklı olmalı.",
    path: ["newPassword"],
  });

export const notificationPreferencesSchema = z
  .object({
    taskDueSoon: z.boolean(),
    taskOverdue: z.boolean(),
    taskAssigned: z.boolean(),
    meetingReminder: z.boolean(),
    announcements: z.boolean(),
    aiBudget: z.boolean(),
  })
  .partial()
  .strict();

export const setReadSchema = z.object({ read: z.boolean() });

export const listNotificationsQuery = z.object({
  filter: z.enum(["all", "unread"]).default("all"),
  cursor: z.string().max(64).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
