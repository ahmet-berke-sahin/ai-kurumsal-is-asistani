import { prisma } from "@/lib/db/prisma";
import { diff, logActivity } from "@/lib/activity";
import { Errors } from "@/lib/errors";
import { can } from "@/lib/permissions/roles";
import { dateOnlyFromInput } from "@/lib/utils/dates";
import type { ProjectInput, ProjectUpdateInput } from "@/lib/validations/work";
import { assertActiveMembers, canManageProject, visibleProjectWhere } from "@/services/access";
import type { Actor } from "@/services/company.service";

const toDate = (v: string | null | undefined) => (v === undefined ? undefined : v ? dateOnlyFromInput(v) : null);

async function assertTeam(actor: Actor, teamId: string | null | undefined) {
  if (!teamId) return;
  const team = await prisma.team.count({ where: { id: teamId, companyId: actor.companyId, deletedAt: null } });
  if (!team) throw Errors.validation("Seçilen ekip bulunamadı.");
}

export async function listProjects(actor: Actor, filter: { status?: string } = {}) {
  const projects = await prisma.project.findMany({
    where: { AND: [visibleProjectWhere(actor), filter.status ? { status: filter.status as never } : {}] },
    orderBy: [{ status: "asc" }, { updatedAt: "desc" }],
    select: {
      id: true,
      name: true,
      description: true,
      status: true,
      startDate: true,
      endDate: true,
      owner: { select: { id: true, name: true } },
      members: { select: { user: { select: { id: true, name: true, image: true } } }, take: 5 },
      _count: { select: { members: true, tasks: { where: { deletedAt: null } } } },
      tasks: { where: { deletedAt: null, status: "DONE" }, select: { id: true } },
    },
  });
  return projects.map(({ tasks, _count, members, ...p }) => ({
    ...p,
    members: members.map((m) => m.user),
    memberCount: _count.members,
    totalTasks: _count.tasks,
    doneTasks: tasks.length,
    progress: _count.tasks ? Math.round((tasks.length / _count.tasks) * 100) : 0,
  }));
}

export async function getProject(actor: Actor, projectId: string) {
  const project = await prisma.project.findFirst({
    where: { AND: [{ id: projectId }, visibleProjectWhere(actor)] },
    select: {
      id: true,
      name: true,
      description: true,
      status: true,
      startDate: true,
      endDate: true,
      createdAt: true,
      team: { select: { id: true, name: true } },
      owner: { select: { id: true, name: true, image: true } },
      members: {
        orderBy: { addedAt: "asc" },
        select: { role: true, addedAt: true, user: { select: { id: true, name: true, email: true, image: true, jobTitle: true } } },
      },
    },
  });
  if (!project) throw Errors.notFound("Proje");

  const counts = await prisma.task.groupBy({
    by: ["status"],
    where: { projectId, companyId: actor.companyId, deletedAt: null },
    _count: { _all: true },
  });
  const byStatus = Object.fromEntries(counts.map((c) => [c.status, c._count._all])) as Record<string, number>;
  const total = counts.reduce((s, c) => s + c._count._all, 0);

  return {
    ...project,
    canManage: await canManageProject(actor, projectId),
    taskCounts: { total, todo: byStatus.TODO ?? 0, inProgress: byStatus.IN_PROGRESS ?? 0, waiting: byStatus.WAITING ?? 0, done: byStatus.DONE ?? 0 },
    progress: total ? Math.round(((byStatus.DONE ?? 0) / total) * 100) : 0,
  };
}

export async function createProject(actor: Actor, input: ProjectInput) {
  if (!can(actor.role, "project:create")) throw Errors.forbidden("Proje oluşturma yetkiniz yok.");
  await assertTeam(actor, input.teamId);

  return prisma.$transaction(async (tx) => {
    const project = await tx.project.create({
      data: {
        companyId: actor.companyId,
        name: input.name,
        description: input.description ?? null,
        status: input.status,
        startDate: toDate(input.startDate) ?? null,
        endDate: toDate(input.endDate) ?? null,
        teamId: input.teamId ?? null,
        ownerId: actor.userId,
        members: { create: { userId: actor.userId, role: "OWNER" } },
      },
      select: { id: true, name: true },
    });
    await logActivity({ companyId: actor.companyId, actorId: actor.userId, entityType: "Project", entityId: project.id, action: "created" }, tx);
    return project;
  });
}

export async function updateProject(actor: Actor, projectId: string, input: ProjectUpdateInput) {
  if (!(await canManageProject(actor, projectId))) throw Errors.notFound("Proje");
  await assertTeam(actor, input.teamId);

  const before = await prisma.project.findUniqueOrThrow({ where: { id: projectId } });
  const data = {
    name: input.name,
    description: input.description,
    status: input.status,
    startDate: toDate(input.startDate),
    endDate: toDate(input.endDate),
    teamId: input.teamId,
  };
  const start = data.startDate === undefined ? before.startDate : data.startDate;
  const end = data.endDate === undefined ? before.endDate : data.endDate;
  if (start && end && end < start) throw Errors.validation("Bitiş tarihi başlangıçtan önce olamaz.");

  const changes = diff(before as unknown as Record<string, unknown>, data);
  const project = await prisma.project.update({ where: { id: projectId }, data, select: { id: true, name: true, status: true } });
  if (Object.keys(changes).length) {
    await logActivity({ companyId: actor.companyId, actorId: actor.userId, entityType: "Project", entityId: projectId, action: "updated", changes });
  }
  return project;
}

/** Soft delete: proje gizlenir; görevler projesiz kalmaz, proje bağlantısıyla birlikte saklanır. */
export async function deleteProject(actor: Actor, projectId: string) {
  if (!(await canManageProject(actor, projectId))) throw Errors.notFound("Proje");
  await prisma.project.update({ where: { id: projectId }, data: { deletedAt: new Date() } });
  await logActivity({ companyId: actor.companyId, actorId: actor.userId, entityType: "Project", entityId: projectId, action: "deleted" });
}

export async function addProjectMembers(actor: Actor, projectId: string, userIds: string[]) {
  if (!(await canManageProject(actor, projectId))) throw Errors.notFound("Proje");
  await assertActiveMembers(actor.companyId, userIds);
  const result = await prisma.projectMember.createMany({
    data: userIds.map((userId) => ({ projectId, userId })),
    skipDuplicates: true,
  });
  if (result.count) {
    await logActivity({ companyId: actor.companyId, actorId: actor.userId, entityType: "Project", entityId: projectId, action: "members_added", changes: { userIds } });
  }
  return result.count;
}

export async function removeProjectMember(actor: Actor, projectId: string, userId: string) {
  if (!(await canManageProject(actor, projectId))) throw Errors.notFound("Proje");
  const project = await prisma.project.findUniqueOrThrow({ where: { id: projectId }, select: { ownerId: true } });
  if (project.ownerId === userId) throw Errors.conflict("Proje sahibi projeden çıkarılamaz.");
  const { count } = await prisma.projectMember.deleteMany({ where: { projectId, userId } });
  if (!count) throw Errors.notFound("Proje üyesi");
  await logActivity({ companyId: actor.companyId, actorId: actor.userId, entityType: "Project", entityId: projectId, action: "member_removed", changes: { userId } });
}

/** Seçim listeleri için görünür projeler (ad + id). */
export async function projectOptions(actor: Actor) {
  return prisma.project.findMany({
    where: { AND: [visibleProjectWhere(actor), { status: { notIn: ["COMPLETED", "CANCELLED"] } }] },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
}

/** Seçim listeleri için şirketin aktif üyeleri. */
export async function memberOptions(actor: Actor) {
  const members = await prisma.companyMember.findMany({
    where: { companyId: actor.companyId, status: "ACTIVE", user: { deletedAt: null } },
    orderBy: { user: { name: "asc" } },
    select: { jobTitle: true, user: { select: { id: true, name: true, image: true, jobTitle: true } } },
  });
  return members.map((m) => ({ id: m.user.id, name: m.user.name, image: m.user.image, jobTitle: m.jobTitle ?? m.user.jobTitle }));
}

export type MemberOption = Awaited<ReturnType<typeof memberOptions>>[number];
export type ProjectOption = Awaited<ReturnType<typeof projectOptions>>[number];
