import type { Prisma } from "@/lib/generated/prisma/client";
import { prisma } from "@/lib/db/prisma";
import { diff, logActivity } from "@/lib/activity";
import { Errors } from "@/lib/errors";
import { can } from "@/lib/permissions/roles";
import { zonedToUtc } from "@/lib/utils/dates";
import type { MeetingInput, MeetingUpdateInput } from "@/lib/validations/work";
import { assertActiveMembers, assertVisibleProject, visibleMeetingWhere } from "@/services/access";
import type { Actor } from "@/services/company.service";
import { taskSelect } from "@/services/task.service";

const listSelect = {
  id: true,
  title: true,
  startsAt: true,
  endsAt: true,
  location: true,
  decisions: true,
  project: { select: { id: true, name: true } },
  organizer: { select: { id: true, name: true } },
  participants: { select: { user: { select: { id: true, name: true, image: true } } } },
  _count: { select: { notes: true, tasks: { where: { deletedAt: null } } } },
} satisfies Prisma.MeetingSelect;

export async function listMeetings(actor: Actor, filter: { when?: "upcoming" | "past"; projectId?: string } = {}, now = new Date()) {
  const upcoming = filter.when !== "past";
  const meetings = await prisma.meeting.findMany({
    // DİKKAT: Koşullar AND ile birleştirilir. Nesne yayma (...) kullanılsaydı tarih filtresindeki
    // `OR` anahtarı görünürlük koşulundaki `OR`'u ezer ve başkalarının toplantıları görünürdü.
    where: {
      AND: [
        visibleMeetingWhere(actor),
        filter.projectId ? { projectId: filter.projectId } : {},
        // Devam eden toplantılar da "yaklaşan" listesinde kalır.
        upcoming
          ? { OR: [{ startsAt: { gte: now } }, { endsAt: { gte: now } }] }
          : { startsAt: { lt: now }, OR: [{ endsAt: null }, { endsAt: { lt: now } }] },
      ],
    },
    orderBy: { startsAt: upcoming ? "asc" : "desc" },
    take: 100,
    select: listSelect,
  });
  return meetings.map(({ participants, ...m }) => ({ ...m, participants: participants.map((p) => p.user) }));
}

export async function getMeeting(actor: Actor, id: string, now = new Date()) {
  const meeting = await prisma.meeting.findFirst({
    where: { AND: [{ id }, visibleMeetingWhere(actor)] },
    select: {
      ...listSelect,
      description: true,
      aiSummary: true,
      notes: {
        orderBy: { createdAt: "asc" },
        select: { id: true, content: true, createdAt: true, author: { select: { id: true, name: true, image: true } } },
      },
      tasks: { where: { deletedAt: null }, orderBy: { createdAt: "asc" }, select: taskSelect },
    },
  });
  if (!meeting) throw Errors.notFound("Toplantı");
  const { participants, ...rest } = meeting;
  return {
    ...rest,
    participants: participants.map((p) => p.user),
    canManage: canManage(actor, meeting.organizer?.id),
    isPast: (meeting.endsAt ?? meeting.startsAt) < now,
  };
}

function canManage(actor: Actor, organizerId: string | null | undefined) {
  return organizerId === actor.userId || can(actor.role, "project:update-any");
}

async function assertManage(actor: Actor, id: string) {
  const m = await prisma.meeting.findFirst({ where: { AND: [{ id }, visibleMeetingWhere(actor)] }, select: { organizerId: true } });
  if (!m) throw Errors.notFound("Toplantı");
  if (!canManage(actor, m.organizerId)) throw Errors.forbidden("Toplantıyı yalnızca düzenleyen kişi değiştirebilir.");
}

export async function createMeeting(actor: Actor, input: MeetingInput) {
  if (input.projectId) await assertVisibleProject(actor, input.projectId);
  const participantIds = [...new Set([actor.userId, ...input.participantIds])];
  await assertActiveMembers(actor.companyId, participantIds);

  const meeting = await prisma.meeting.create({
    data: {
      companyId: actor.companyId,
      title: input.title,
      description: input.description ?? null,
      startsAt: zonedToUtc(input.startsAt),
      endsAt: input.endsAt ? zonedToUtc(input.endsAt) : null,
      location: input.location ?? null,
      projectId: input.projectId ?? null,
      organizerId: actor.userId,
      participants: { create: participantIds.map((userId) => ({ userId })) },
    },
    select: { id: true, title: true },
  });
  await logActivity({ companyId: actor.companyId, actorId: actor.userId, entityType: "Meeting", entityId: meeting.id, action: "created" });
  return meeting;
}

export async function updateMeeting(actor: Actor, id: string, input: MeetingUpdateInput) {
  await assertManage(actor, id);
  if (input.projectId) await assertVisibleProject(actor, input.projectId);
  const before = await prisma.meeting.findUniqueOrThrow({ where: { id }, include: { participants: { select: { userId: true } } } });

  const data = {
    title: input.title,
    description: input.description,
    startsAt: input.startsAt ? zonedToUtc(input.startsAt) : undefined,
    endsAt: input.endsAt === undefined ? undefined : input.endsAt ? zonedToUtc(input.endsAt) : null,
    location: input.location,
    projectId: input.projectId,
    decisions: input.decisions,
  };
  const start = data.startsAt ?? before.startsAt;
  const end = data.endsAt === undefined ? before.endsAt : data.endsAt;
  if (end && end <= start) throw Errors.validation("Bitiş saati başlangıçtan sonra olmalı.");

  await prisma.$transaction(async (tx) => {
    await tx.meeting.update({ where: { id }, data });
    if (input.participantIds) {
      const ids = [...new Set([before.organizerId ?? actor.userId, ...input.participantIds])];
      await assertActiveMembers(actor.companyId, ids, tx);
      await tx.meetingParticipant.deleteMany({ where: { meetingId: id, userId: { notIn: ids } } });
      await tx.meetingParticipant.createMany({ data: ids.map((userId) => ({ meetingId: id, userId })), skipDuplicates: true });
    }
    const changes = diff(before as unknown as Record<string, unknown>, data);
    if (Object.keys(changes).length) {
      await logActivity({ companyId: actor.companyId, actorId: actor.userId, entityType: "Meeting", entityId: id, action: "updated", changes: changes as Prisma.InputJsonValue }, tx);
    }
  });
}

export async function deleteMeeting(actor: Actor, id: string) {
  await assertManage(actor, id);
  await prisma.meeting.update({ where: { id }, data: { deletedAt: new Date() } });
}

/** Toplantıyı görebilen herkes (katılımcılar) not ekleyebilir. */
export async function addMeetingNote(actor: Actor, meetingId: string, content: string) {
  const m = await prisma.meeting.count({ where: { AND: [{ id: meetingId }, visibleMeetingWhere(actor)] } });
  if (!m) throw Errors.notFound("Toplantı");
  return prisma.meetingNote.create({
    data: { meetingId, authorId: actor.userId, content },
    select: { id: true, content: true, createdAt: true, author: { select: { id: true, name: true, image: true } } },
  });
}

/** Not yalnızca yazarı (veya ADMIN) tarafından silinebilir. */
export async function deleteMeetingNote(actor: Actor, meetingId: string, noteId: string) {
  const note = await prisma.meetingNote.findFirst({
    where: { id: noteId, meetingId, meeting: visibleMeetingWhere(actor) },
    select: { authorId: true },
  });
  if (!note) throw Errors.notFound("Not");
  if (note.authorId !== actor.userId && !can(actor.role, "project:update-any")) {
    throw Errors.forbidden("Yalnızca kendi notunuzu silebilirsiniz.");
  }
  await prisma.meetingNote.delete({ where: { id: noteId } });
}
