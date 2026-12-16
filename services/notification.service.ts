import type { NotificationType, Prisma } from "@/lib/generated/prisma/client";
import { prisma } from "@/lib/db/prisma";
import { Errors } from "@/lib/errors";

/**
 * Uygulama içi bildirimler.
 *
 * Bildirimler kullanıcıya aittir. Şirkete bağlı bildirimler yalnızca o şirket
 * aktifken gösterilir; şirketsiz bildirimler (ör. yeni şirket daveti) her zaman görünür.
 */

type Db = Prisma.TransactionClient | typeof prisma;

/** Bildirim türü → kullanıcının kapatabileceği tercih alanı. Listede olmayan türler her zaman gönderilir. */
const PREFERENCE_FIELD: Partial<Record<NotificationType, keyof NotificationPreferences>> = {
  TASK_DUE_SOON: "taskDueSoon",
  TASK_OVERDUE: "taskOverdue",
  TASK_ASSIGNED: "taskAssigned",
  MEETING_REMINDER: "meetingReminder",
  ANNOUNCEMENT: "announcements",
  AI_BUDGET_WARNING: "aiBudget",
};

export type NotificationPreferences = {
  taskDueSoon: boolean;
  taskOverdue: boolean;
  taskAssigned: boolean;
  meetingReminder: boolean;
  announcements: boolean;
  aiBudget: boolean;
};

export const DEFAULT_PREFERENCES: NotificationPreferences = {
  taskDueSoon: true,
  taskOverdue: true,
  taskAssigned: true,
  meetingReminder: true,
  announcements: true,
  aiBudget: true,
};

export type NewNotification = {
  userId: string;
  companyId?: string | null;
  type: NotificationType;
  title: string;
  body?: string | null;
  link?: string | null;
  /** Verilirse aynı kullanıcıya aynı anahtarla ikinci bildirim oluşturulmaz. */
  dedupeKey?: string | null;
};

/**
 * Bildirim oluşturur — kullanıcı bu türü tercihlerinden kapattıysa oluşturmaz.
 * @returns oluşturulduysa true
 */
export async function notify(input: NewNotification, db: Db = prisma): Promise<boolean> {
  const field = PREFERENCE_FIELD[input.type];
  if (field) {
    const prefs = await db.notificationPreference.findUnique({ where: { userId: input.userId } });
    if (prefs && prefs[field] === false) return false;
  }
  const data = {
    userId: input.userId,
    companyId: input.companyId ?? null,
    type: input.type,
    title: input.title,
    body: input.body ?? null,
    link: input.link ?? null,
    dedupeKey: input.dedupeKey ?? null,
  };
  if (!data.dedupeKey) {
    await db.notification.create({ data });
    return true;
  }
  // Tekrar anahtarı: aynı anda iki süreç çalışsa bile benzersiz indeks tek kayda izin verir.
  const created = await db.notification.createMany({ data: [data], skipDuplicates: true });
  return created.count > 0;
}

function visibleWhere(userId: string, companyId: string | null): Prisma.NotificationWhereInput {
  return {
    userId,
    OR: [{ companyId: null }, ...(companyId ? [{ companyId }] : [])],
  };
}

export async function countUnread(userId: string, companyId: string | null) {
  return prisma.notification.count({ where: { ...visibleWhere(userId, companyId), readAt: null } });
}

export async function listNotifications(
  userId: string,
  companyId: string | null,
  options: { unreadOnly?: boolean; cursor?: string; limit?: number } = {},
) {
  const limit = Math.min(Math.max(options.limit ?? 20, 1), 50);
  const items = await prisma.notification.findMany({
    where: { ...visibleWhere(userId, companyId), ...(options.unreadOnly ? { readAt: null } : {}) },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(options.cursor ? { cursor: { id: options.cursor }, skip: 1 } : {}),
    select: { id: true, type: true, title: true, body: true, link: true, readAt: true, createdAt: true },
  });
  const hasMore = items.length > limit;
  const page = hasMore ? items.slice(0, limit) : items;
  return { items: page, nextCursor: hasMore ? page[page.length - 1].id : null };
}

/** Bildirimi okundu / okunmadı yapar. Başka kullanıcının bildirimi NOT_FOUND döner. */
export async function setRead(userId: string, notificationId: string, read: boolean) {
  const result = await prisma.notification.updateMany({
    where: { id: notificationId, userId },
    data: { readAt: read ? new Date() : null },
  });
  if (result.count === 0) throw Errors.notFound("Bildirim");
}

export async function markAllRead(userId: string, companyId: string | null) {
  const result = await prisma.notification.updateMany({
    where: { ...visibleWhere(userId, companyId), readAt: null },
    data: { readAt: new Date() },
  });
  return result.count;
}

export async function getPreferences(userId: string): Promise<NotificationPreferences> {
  const prefs = await prisma.notificationPreference.findUnique({ where: { userId } });
  if (!prefs) return DEFAULT_PREFERENCES;
  const { taskDueSoon, taskOverdue, taskAssigned, meetingReminder, announcements, aiBudget } = prefs;
  return { taskDueSoon, taskOverdue, taskAssigned, meetingReminder, announcements, aiBudget };
}

export async function updatePreferences(userId: string, input: Partial<NotificationPreferences>) {
  const prefs = await prisma.notificationPreference.upsert({
    where: { userId },
    create: { userId, ...DEFAULT_PREFERENCES, ...input },
    update: input,
  });
  const { taskDueSoon, taskOverdue, taskAssigned, meetingReminder, announcements, aiBudget } = prefs;
  return { taskDueSoon, taskOverdue, taskAssigned, meetingReminder, announcements, aiBudget };
}
