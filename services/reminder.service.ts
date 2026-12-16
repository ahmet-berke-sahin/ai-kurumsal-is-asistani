import "server-only";
import { prisma } from "@/lib/db/prisma";
import type { Prisma } from "@/lib/generated/prisma/client";
import { addDays, dayKey } from "@/lib/utils/dates";
import { notify, type NewNotification } from "@/services/notification.service";

/**
 * ZAMANLANMIŞ HATIRLATMALAR
 *
 *  - Görev yaklaşıyor (TASK_DUE_SOON): açık, atanmış ve teslimi bugün veya yarın olan görevler.
 *  - Görev gecikti (TASK_OVERDUE): açık, atanmış ve teslim tarihi geçmiş görevler.
 *  - Toplantı (MEETING_REMINDER): önümüzdeki 24 saatte başlayacak toplantılar (katılımcılar + düzenleyen).
 *
 * Her bildirimin bir tekrar anahtarı vardır (`Notification.dedupeKey`, kullanıcıyla birlikte benzersiz):
 * aynı hatırlatma iki kez gönderilmez; teslim tarihi veya toplantı saati değişirse yeni hatırlatma gider.
 * Yalnızca şirketin AKTİF üyelerine gönderilir ve kullanıcının bildirim tercihlerine uyulur (notify).
 *
 * Tetikleme: production'da `GET/POST /api/cron/reminders` (CRON_SECRET ile), ayrıca kullanıcı uygulamayı
 * açtığında yalnızca kendi hatırlatmaları için (en fazla 10 dakikada bir, bkz. ensureUserReminders).
 */

const MAX_ROWS = 2_000;
const dayLabel = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", timeZone: "Europe/Istanbul" });
const timeLabel = new Intl.DateTimeFormat("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });

export type ReminderScope = { userId: string; companyId: string } | null;
export type ReminderResult = { dueSoon: number; overdue: number; meetings: number };

function relativeDay(date: Date, now: Date) {
  const k = dayKey(date);
  if (k === dayKey(now)) return "bugün";
  if (k === dayKey(addDays(now, 1))) return "yarın";
  return dayLabel.format(date);
}

/** Yalnızca (şirket, kullanıcı) çifti aktif üyelikse gönderilir. */
async function activePairs(pairs: { companyId: string; userId: string }[]) {
  if (pairs.length === 0) return new Set<string>();
  const rows = await prisma.companyMember.findMany({
    where: {
      status: "ACTIVE",
      company: { deletedAt: null },
      OR: [...new Map(pairs.map((p) => [`${p.companyId}|${p.userId}`, p])).values()].map((p) => ({ companyId: p.companyId, userId: p.userId })),
    },
    select: { companyId: true, userId: true },
  });
  return new Set(rows.map((r) => `${r.companyId}|${r.userId}`));
}

/** Daha önce gönderilmiş anahtarları atlar (gereksiz yazma denemesi yapılmasın). */
async function sendNew(items: (NewNotification & { companyId: string; dedupeKey: string })[]) {
  if (items.length === 0) return 0;
  const active = await activePairs(items);
  const candidates = items.filter((i) => active.has(`${i.companyId}|${i.userId}`));
  if (candidates.length === 0) return 0;
  const existing = await prisma.notification.findMany({
    where: { OR: candidates.map((c) => ({ userId: c.userId, dedupeKey: c.dedupeKey })) },
    select: { userId: true, dedupeKey: true },
  });
  const sent = new Set(existing.map((e) => `${e.userId}|${e.dedupeKey}`));
  let count = 0;
  for (const item of candidates) {
    if (sent.has(`${item.userId}|${item.dedupeKey}`)) continue;
    if (await notify(item)) count++;
  }
  return count;
}

export async function runReminders(now = new Date(), scope: ReminderScope = null): Promise<ReminderResult> {
  const tomorrowKey = dayKey(addDays(now, 1));
  const baseTask: Prisma.TaskWhereInput = {
    deletedAt: null,
    status: { not: "DONE" },
    assigneeId: scope ? scope.userId : { not: null },
    ...(scope ? { companyId: scope.companyId } : { company: { deletedAt: null } }),
    OR: [{ projectId: null }, { project: { deletedAt: null } }],
  };
  // Teslim tarihi seçilen günün sonudur (23:59:59): "yarın biter" = yarının sonundan önce.
  const endOfTomorrow = addDays(now, 3); // geniş aralık; kesin süzme aşağıda gün anahtarıyla yapılır
  const [dueSoon, overdue, meetings] = await Promise.all([
    prisma.task.findMany({
      where: { ...baseTask, dueDate: { gte: now, lt: endOfTomorrow } },
      select: { id: true, title: true, companyId: true, assigneeId: true, dueDate: true },
      orderBy: { dueDate: "asc" },
      take: MAX_ROWS,
    }),
    prisma.task.findMany({
      where: { ...baseTask, dueDate: { lt: now, gte: addDays(now, -30) } },
      select: { id: true, title: true, companyId: true, assigneeId: true, dueDate: true },
      orderBy: { dueDate: "desc" },
      take: MAX_ROWS,
    }),
    prisma.meeting.findMany({
      where: {
        deletedAt: null,
        startsAt: { gt: now, lte: addDays(now, 1) },
        ...(scope
          ? { companyId: scope.companyId, OR: [{ organizerId: scope.userId }, { participants: { some: { userId: scope.userId } } }] }
          : { company: { deletedAt: null } }),
      },
      select: { id: true, title: true, companyId: true, startsAt: true, organizerId: true, participants: { select: { userId: true } } },
      orderBy: { startsAt: "asc" },
      take: MAX_ROWS,
    }),
  ]);

  const dueItems = dueSoon
    .filter((t) => t.dueDate && dayKey(t.dueDate) <= tomorrowKey)
    .map((t) => ({
      userId: t.assigneeId!,
      companyId: t.companyId,
      type: "TASK_DUE_SOON" as const,
      title: "Teslim tarihi yaklaşıyor",
      body: `"${t.title}" görevinin son günü ${relativeDay(t.dueDate!, now)}.`,
      link: `/gorevler?gorev=${t.id}`,
      dedupeKey: `task-due:${t.id}:${dayKey(t.dueDate!)}`,
    }));

  const overdueItems = overdue.map((t) => ({
    userId: t.assigneeId!,
    companyId: t.companyId,
    type: "TASK_OVERDUE" as const,
    title: "Geciken görev",
    body: `"${t.title}" görevinin teslim tarihi (${dayLabel.format(t.dueDate!)}) geçti.`,
    link: `/gorevler?gorev=${t.id}`,
    dedupeKey: `task-overdue:${t.id}:${dayKey(t.dueDate!)}`,
  }));

  const meetingItems = meetings.flatMap((m) => {
    const users = new Set([...(m.organizerId ? [m.organizerId] : []), ...m.participants.map((p) => p.userId)]);
    if (scope) for (const u of [...users]) if (u !== scope.userId) users.delete(u);
    return [...users].map((userId) => ({
      userId,
      companyId: m.companyId,
      type: "MEETING_REMINDER" as const,
      title: "Toplantı hatırlatması",
      // Saatten sonra ek kullanılmaz ("14:00'te", "10:00'da" sayıya göre değişir).
      body: `${m.title} · Başlangıç: ${relativeDay(m.startsAt, now)}, saat ${timeLabel.format(m.startsAt)}`,
      link: `/toplantilar/${m.id}`,
      dedupeKey: `meeting:${m.id}:${m.startsAt.toISOString()}`,
    }));
  });

  return {
    dueSoon: await sendNew(dueItems),
    overdue: await sendNew(overdueItems),
    meetings: await sendNew(meetingItems),
  };
}

// ---------------------------------------------------------------------------
// Kullanıcı uygulamayı açtığında (zamanlayıcı olmayan ortamlar için)
// ---------------------------------------------------------------------------

const lastRun = new Map<string, number>();
const USER_INTERVAL_MS = 10 * 60_000;

/**
 * Kullanıcının kendi hatırlatmalarını en fazla 10 dakikada bir üretir. Hata uygulamayı bozmaz.
 * Bellek içi sınır süreç başınadır; tekrar anahtarı sayesinde birden çok süreç olsa da çift bildirim oluşmaz.
 */
export async function ensureUserReminders(userId: string, companyId: string | null, now = new Date()) {
  if (!companyId) return;
  const key = `${companyId}|${userId}`;
  const last = lastRun.get(key) ?? 0;
  if (now.getTime() - last < USER_INTERVAL_MS) return;
  lastRun.set(key, now.getTime());
  if (lastRun.size > 10_000) lastRun.clear();
  try {
    await runReminders(now, { userId, companyId });
  } catch {
    lastRun.delete(key);
    console.error("[reminders] kullanıcı hatırlatmaları üretilemedi");
  }
}

/** Testler için bellek içi sınırı sıfırlar. */
export function resetReminderThrottleForTests() {
  lastRun.clear();
}
