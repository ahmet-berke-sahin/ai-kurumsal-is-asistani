import "server-only";
import { prisma } from "@/lib/db/prisma";
import { PRIORITY_LABELS, PROJECT_STATUS, TASK_STATUS_LABELS } from "@/lib/labels";
import { textSearch } from "@/lib/search";
import type { Prisma } from "@/lib/generated/prisma/client";
import { addDays, dateOnlyKey, dayKey, startOfDay, zonedToUtc } from "@/lib/utils/dates";
import { readableNoteWhere, visibleMeetingWhere, visibleProjectWhere, visibleTaskWhere } from "@/services/access";
import type { Actor } from "@/services/company.service";

/**
 * AI ASİSTANI İÇİN BAĞLAM SEÇİMİ (retrieval)
 *
 * Bütün veritabanı modele GÖNDERİLMEZ. Akış:
 *  1. Sorudan tarih aralığı, proje adları, konu (toplantı/görev/not) ve anahtar kelimeler çıkarılır.
 *  2. Kayıtlar YALNIZCA kullanıcının erişebildiği kapsamda (services/access.ts kuralları) sorgulanır:
 *     iş kayıtları sadece kendi kayıtları, özel notlar sadece kendi notları.
 *  3. Her kayıttan kısa bir özet alınır, toplam boyut sınırlanır ve her kayda bir referans (K1, K2…) verilir.
 * Model bu referanslarla kaynak gösterir; sunucu yalnızca gerçekten gönderilen referansları kabul eder.
 */

export type SourceType = "WorkLog" | "Task" | "Meeting" | "Note" | "Project";

/** Modele giden kayıt türü adları (model İngilizce kod yerine Türkçe ad görür). */
export const SOURCE_TYPE_LABELS: Record<SourceType, string> = {
  WorkLog: "İş kaydı",
  Task: "Görev",
  Meeting: "Toplantı",
  Note: "Not",
  Project: "Proje",
};
export type Source = { ref: string; type: SourceType; id: string; title: string; date: string | null; href: string };

type Record_ = Source & { data: Record<string, unknown> };

export type RetrievedContext = {
  range: { from: string; to: string; label: string } | null;
  records: Record_[];
};

const STOPWORDS = new Set(
  "bana bunu şunu için gibi kadar daha nasıl neler nedir hangi hangisi olan olarak ile ve veya ama çok her bir bu şu o ben sen biz siz onlar mı mi mu mü var yok tüm bütün özetle anlat göster hazırla raporla yap yaptım yaptığım işler işleri işlerimi neydi nelerdi toplam kaç tane son ilk geçen gelecek bugün yarın dün hafta haftaki ay ayki gün günde günlük proje projede projesinde projeleri görev görevler görevlerim toplantı toplantıda toplantımızda toplantısında karar kararlar not notlar kalan bekleyen tamamladığım tamamlanan bitirmem gereken gerekiyor konuşmuştuk çalıştım üzerinde yöneticime yöneticiye sunabileceğim şekilde".split(
    " ",
  ),
);

const lower = (s: string) => s.toLocaleLowerCase("tr");
const clip = (s: string | null | undefined, n: number) => (s ? (s.length > n ? `${s.slice(0, n)}…` : s) : null);

/** Türkçe zaman ifadelerini İstanbul saatine göre tarih aralığına çevirir. */
export function detectRange(question: string, now = new Date()): RetrievedContext["range"] {
  const q = lower(question);
  const today = startOfDay(now);
  const dow = (new Date(`${dayKey(now)}T12:00:00Z`).getUTCDay() + 6) % 7; // Pazartesi = 0
  const weekStart = addDays(today, -dow);
  const monthStart = zonedToUtc(`${dayKey(now).slice(0, 7)}-01T00:00`);
  const prevMonthStart = zonedToUtc(`${dayKey(addDays(monthStart, -1)).slice(0, 7)}-01T00:00`);
  const r = (from: Date, to: Date, label: string) => ({ from: from.toISOString(), to: to.toISOString(), label });

  const lastN = q.match(/son\s+(\d{1,3})\s+gün/);
  if (lastN) return r(addDays(today, -Number(lastN[1]) + 1), addDays(today, 1), `Son ${lastN[1]} gün`);
  if (/geçen\s+hafta/.test(q)) return r(addDays(weekStart, -7), weekStart, "Geçen hafta");
  if (/bu\s+hafta/.test(q)) return r(weekStart, addDays(weekStart, 7), "Bu hafta");
  if (/geçen\s+ay/.test(q)) return r(prevMonthStart, monthStart, "Geçen ay");
  if (/bu\s+ay/.test(q)) return r(monthStart, zonedToUtc(`${dayKey(addDays(monthStart, 32)).slice(0, 7)}-01T00:00`), "Bu ay");
  if (/\byarın/.test(q)) return r(addDays(today, 1), addDays(today, 2), "Yarın");
  if (/\bdün/.test(q)) return r(addDays(today, -1), today, "Dün");
  if (/\bbugün/.test(q)) return r(today, addDays(today, 1), "Bugün");
  return null;
}

export function keywords(question: string) {
  return [
    ...new Set(
      lower(question)
        .replace(/[^\p{L}\p{N}\s]/gu, " ")
        .split(/\s+/)
        .filter((w) => w.length >= 3 && !STOPWORDS.has(w)),
    ),
  ].slice(0, 6);
}

const MAX_CONTEXT_CHARS = 14_000;

export async function retrieveContext(actor: Actor, question: string, now = new Date()): Promise<RetrievedContext> {
  const q = lower(question);
  const range = detectRange(question, now);
  const words = keywords(question);
  const from = range ? new Date(range.from) : addDays(startOfDay(now), -30);
  const to = range ? new Date(range.to) : addDays(startOfDay(now), 1);
  const future = range ? new Date(range.from) >= startOfDay(now) : false;

  const wantsMeetings = /toplantı|karar|görüş|konuş/.test(q);
  const wantsNotes = /\bnot/.test(q);
  const wantsOpen = /bekle|kalan|yapmam|bitirmem|gereken|açık|geciken|yarın|teslim/.test(q) || future;

  // Proje eşleştirme: yalnızca kullanıcının görebildiği projeler arasında.
  const projects = await prisma.project.findMany({
    where: visibleProjectWhere(actor),
    select: { id: true, name: true, status: true, endDate: true },
  });
  const matched = projects.filter((p) => {
    const name = lower(p.name);
    if (q.includes(name)) return true;
    return name
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !STOPWORDS.has(w))
      .some((w) => words.includes(w));
  });
  const projectIds = matched.map((p) => p.id);
  const textMatch = (fields: string[]) =>
    words.length ? { OR: words.flatMap((w) => textSearch(fields, w).OR) } : null;

  const taskWhere = await visibleTaskWhere(actor);
  const taskSelect = {
    id: true,
    title: true,
    status: true,
    priority: true,
    dueDate: true,
    completedAt: true,
    project: { select: { name: true } },
    assignee: { select: { name: true } },
  } satisfies Prisma.TaskSelect;

  const logScope: Prisma.WorkLogWhereInput[] = [{ workDate: { gte: dateOnly(from), lt: dateOnly(to) } }];
  if (projectIds.length) logScope.push({ projectId: { in: projectIds } });
  const logText = textMatch(["title", "content"]);
  if (logText && !range) logScope.push(logText as Prisma.WorkLogWhereInput);

  const [logs, openTasks, doneTasks, projectTasks, keywordTasks, meetings, notes] = await Promise.all([
    // İş kayıtları: YALNIZCA kullanıcının kendi kayıtları.
    prisma.workLog.findMany({
      where: { companyId: actor.companyId, userId: actor.userId, deletedAt: null, OR: logScope },
      orderBy: { workDate: "desc" },
      take: 15,
      select: { id: true, title: true, content: true, summary: true, workDate: true, completedItems: true, pendingItems: true, project: { select: { name: true } } },
    }),
    prisma.task.findMany({
      where: {
        AND: [
          taskWhere,
          { assigneeId: actor.userId, status: { not: "DONE" } },
          // Gelecek bir gün/hafta sorulursa: o zamana kadar teslim edilmesi gerekenler (gecikenler dahil) ve tarihsiz açık görevler.
          future && range ? { OR: [{ dueDate: { lt: to } }, { dueDate: null }] } : {},
        ],
      },
      orderBy: [{ dueDate: { sort: "asc", nulls: "last" } }],
      take: wantsOpen ? 20 : 10,
      select: taskSelect,
    }),
    prisma.task.findMany({
      where: { AND: [taskWhere, { assigneeId: actor.userId, status: "DONE", completedAt: { gte: from, lt: to } }] },
      orderBy: { completedAt: "desc" },
      take: 20,
      select: taskSelect,
    }),
    projectIds.length
      ? prisma.task.findMany({
          where: { AND: [taskWhere, { projectId: { in: projectIds } }] },
          orderBy: [{ status: "asc" }, { dueDate: { sort: "asc", nulls: "last" } }],
          take: 25,
          select: taskSelect,
        })
      : Promise.resolve([]),
    words.length && !projectIds.length
      ? prisma.task.findMany({ where: { AND: [taskWhere, textMatch(["title"]) as Prisma.TaskWhereInput] }, take: 10, select: taskSelect })
      : Promise.resolve([]),
    prisma.meeting.findMany({
      where: {
        AND: [
          visibleMeetingWhere(actor),
          {
            OR: [
              { startsAt: { gte: from, lt: to } },
              ...(projectIds.length ? [{ projectId: { in: projectIds } }] : []),
              ...(wantsMeetings && !range ? [{ startsAt: { gte: addDays(now, -60) } }] : []),
            ],
          },
        ],
      },
      orderBy: { startsAt: "desc" },
      take: wantsMeetings ? 6 : 4,
      select: {
        id: true,
        title: true,
        startsAt: true,
        decisions: true,
        aiSummary: true,
        location: true,
        project: { select: { name: true } },
        notes: { orderBy: { createdAt: "asc" }, take: 6, select: { content: true, author: { select: { name: true } } } },
      },
    }),
    wantsNotes || words.length
      ? prisma.note.findMany({
          where: { AND: [readableNoteWhere(actor), wantsNotes && !words.length ? {} : ((textMatch(["title", "content"]) ?? {}) as Prisma.NoteWhereInput)] },
          orderBy: { updatedAt: "desc" },
          take: 5,
          select: { id: true, title: true, content: true, visibility: true, updatedAt: true },
        })
      : Promise.resolve([]),
  ]);

  const records: Record_[] = [];
  const add = (r: Omit<Record_, "ref">) => records.push({ ...r, ref: `K${records.length + 1}` });

  for (const p of matched) {
    const counts = await prisma.task.groupBy({ by: ["status"], where: { AND: [taskWhere, { projectId: p.id }] }, _count: { _all: true } });
    add({
      type: "Project",
      id: p.id,
      title: p.name,
      date: p.endDate ? dateOnlyKey(p.endDate) : null,
      href: `/projeler/${p.id}`,
      data: { durum: PROJECT_STATUS[p.status], gorevSayilari: Object.fromEntries(counts.map((c) => [TASK_STATUS_LABELS[c.status], c._count._all])) },
    });
  }
  for (const l of logs) {
    const date = dateOnlyKey(l.workDate);
    add({
      type: "WorkLog",
      id: l.id,
      title: l.title,
      date,
      href: `/is-kayitlari?baslangic=${date}&bitis=${date}`,
      data: { proje: l.project?.name ?? null, metin: clip(l.summary ?? l.content, 500), tamamlanan: l.completedItems.slice(0, 8), bekleyen: l.pendingItems.slice(0, 8) },
    });
  }
  const seenTasks = new Set<string>();
  for (const t of [...openTasks, ...doneTasks, ...projectTasks, ...keywordTasks]) {
    if (seenTasks.has(t.id)) continue;
    seenTasks.add(t.id);
    add({
      type: "Task",
      id: t.id,
      title: t.title,
      date: t.completedAt ? dayKey(t.completedAt) : t.dueDate ? dayKey(t.dueDate) : null,
      href: `/gorevler?gorev=${t.id}`,
      data: {
        durum: TASK_STATUS_LABELS[t.status],
        oncelik: PRIORITY_LABELS[t.priority],
        teslim: t.dueDate ? dayKey(t.dueDate) : null,
        tamamlanma: t.completedAt ? dayKey(t.completedAt) : null,
        proje: t.project?.name ?? null,
        sorumlu: t.assignee?.name ?? null,
      },
    });
  }
  for (const m of meetings) {
    add({
      type: "Meeting",
      id: m.id,
      title: m.title,
      date: dayKey(m.startsAt),
      href: `/toplantilar/${m.id}`,
      data: {
        proje: m.project?.name ?? null,
        kararlar: m.decisions.slice(0, 10),
        ozet: clip(m.aiSummary, 600),
        notlar: m.notes.map((n) => `${n.author?.name ?? "?"}: ${clip(n.content, 300)}`),
      },
    });
  }
  for (const n of notes) {
    add({
      type: "Note",
      id: n.id,
      title: n.title,
      date: dayKey(n.updatedAt),
      href: `/notlar?ara=${encodeURIComponent(n.title.slice(0, 50))}`,
      data: { gorunurluk: n.visibility, metin: clip(n.content, 400) },
    });
  }

  // Sorunun konusuna göre ilgili kayıt türleri öne alınır (boyut sınırında kesilmesinler diye).
  const priority: SourceType[] = [
    "Project",
    ...(wantsMeetings ? (["Meeting"] as const) : []),
    ...(wantsNotes ? (["Note"] as const) : []),
    ...(wantsOpen ? (["Task"] as const) : []),
    "WorkLog",
    "Task",
    "Meeting",
    "Note",
  ];
  const rank = (t: SourceType) => priority.indexOf(t);
  records.sort((a, b) => rank(a.type) - rank(b.type));
  records.forEach((r, i) => (r.ref = `K${i + 1}`));

  // Boyut sınırı: maliyet ve performans için bağlam en fazla ~14 bin karakter.
  let size = 0;
  const limited = records.filter((r) => {
    size += JSON.stringify(r.data).length + r.title.length + 60;
    return size <= MAX_CONTEXT_CHARS;
  });
  return { range, records: limited };
}

/** DATE sütunları UTC gece yarısı saklanır; İstanbul gün anahtarından UTC gün başına çevirir. */
function dateOnly(d: Date) {
  return new Date(`${dayKey(d)}T00:00:00Z`);
}
