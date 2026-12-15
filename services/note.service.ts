import type { Prisma } from "@/lib/generated/prisma/client";
import { prisma } from "@/lib/db/prisma";
import { Errors } from "@/lib/errors";
import type { NoteInput, NoteUpdateInput } from "@/lib/validations/work";
import { assertVisibleProject } from "@/services/access";
import type { Actor } from "@/services/company.service";

/**
 * Notlar.
 *
 * PRIVATE notlar YALNIZCA yazarına görünür — şirket yöneticileri (ADMIN dahil) dahil
 * hiç kimse göremez, listeleyemez veya düzenleyemez. COMPANY notları şirketin tüm
 * üyeleri okuyabilir; düzenleme ve silme her durumda yalnızca yazara aittir.
 */

const select = {
  id: true,
  title: true,
  content: true,
  visibility: true,
  pinned: true,
  createdAt: true,
  updatedAt: true,
  project: { select: { id: true, name: true } },
  author: { select: { id: true, name: true, image: true } },
} satisfies Prisma.NoteSelect;

export type NoteDTO = Prisma.NoteGetPayload<{ select: typeof select }>;

function readableWhere(actor: Actor): Prisma.NoteWhereInput {
  return {
    companyId: actor.companyId,
    deletedAt: null,
    OR: [{ authorId: actor.userId }, { visibility: "COMPANY" }],
  };
}

export async function listNotes(actor: Actor, filter: { scope?: "mine" | "company"; q?: string; projectId?: string } = {}) {
  return prisma.note.findMany({
    where: {
      AND: [
        readableWhere(actor),
        filter.scope === "mine" ? { authorId: actor.userId } : {},
        filter.scope === "company" ? { visibility: "COMPANY" } : {},
        filter.projectId ? { projectId: filter.projectId } : {},
        filter.q ? { OR: [{ title: { contains: filter.q, mode: "insensitive" } }, { content: { contains: filter.q, mode: "insensitive" } }] } : {},
      ],
    },
    // Sabitleme yalnızca yazarın kendi görünümünde öne alır; başkalarının sabitledikleri sıralamayı etkilemez.
    orderBy: [{ pinned: "desc" }, { updatedAt: "desc" }],
    take: 200,
    select,
  });
}

async function assertAuthor(actor: Actor, id: string) {
  const note = await prisma.note.findFirst({ where: { id, ...readableWhere(actor) }, select: { authorId: true } });
  // Başkasının özel notu "yok" gibi davranır (varlığı sızdırılmaz).
  if (!note) throw Errors.notFound("Not");
  if (note.authorId !== actor.userId) throw Errors.forbidden("Yalnızca kendi notlarınızı düzenleyebilirsiniz.");
}

export async function createNote(actor: Actor, input: NoteInput) {
  if (input.projectId) await assertVisibleProject(actor, input.projectId);
  return prisma.note.create({
    data: {
      companyId: actor.companyId,
      authorId: actor.userId,
      title: input.title,
      content: input.content,
      visibility: input.visibility,
      pinned: input.pinned,
      projectId: input.projectId ?? null,
    },
    select,
  });
}

export async function updateNote(actor: Actor, id: string, input: NoteUpdateInput) {
  await assertAuthor(actor, id);
  if (input.projectId) await assertVisibleProject(actor, input.projectId);
  return prisma.note.update({
    where: { id },
    data: {
      title: input.title,
      content: input.content,
      visibility: input.visibility,
      pinned: input.pinned,
      projectId: input.projectId,
    },
    select,
  });
}

export async function deleteNote(actor: Actor, id: string) {
  await assertAuthor(actor, id);
  await prisma.note.update({ where: { id }, data: { deletedAt: new Date() } });
}
