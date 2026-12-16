import { prisma } from "@/lib/db/prisma";
import { AUDIT_CATEGORIES, auditActionLabel, type AuditCategory } from "@/lib/audit-labels";
import { Errors } from "@/lib/errors";
import { fmt } from "@/lib/format";
import type { Prisma } from "@/lib/generated/prisma/client";
import { can, ROLE_LABELS, type Permission, type Role } from "@/lib/permissions/roles";
import { addDays, dayKey, startOfDay, zonedToUtc } from "@/lib/utils/dates";
import type { Actor } from "@/services/company.service";

/**
 * Admin paneli: şirket geneli özet ve denetim kaydı.
 *
 * Özet yalnızca SAYILAR içerir. İş kayıtlarının içeriği ve özel notlar burada
 * kullanılmaz; iş kayıtları yalnızca adet olarak sayılır.
 */

function assertCan(actor: Actor, permission: Permission) {
  if (!can(actor.role, permission)) throw Errors.forbidden();
}

const shortLabel = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", timeZone: "Europe/Istanbul" });

export async function companyOverview(actor: Actor, now = new Date()) {
  assertCan(actor, "company:update");
  const c = actor.companyId;
  const today = startOfDay(now);
  const weekAgo = addDays(today, -6);
  const seriesStart = addDays(today, -13);
  const monthStart = zonedToUtc(`${dayKey(now).slice(0, 7)}-01T00:00`);
  const liveTask = { companyId: c, deletedAt: null };

  const [
    roleGroups,
    disabledMembers,
    pendingInvitations,
    teams,
    projectGroups,
    openTasks,
    overdueTasks,
    unassignedTasks,
    completedTasks,
    workLogs,
    upcomingMeetings,
    aiMonth,
    budget,
    recentAudit,
  ] = await Promise.all([
    prisma.companyMember.groupBy({ by: ["role"], where: { companyId: c, status: "ACTIVE" }, _count: { _all: true } }),
    prisma.companyMember.count({ where: { companyId: c, status: "DISABLED" } }),
    prisma.invitation.count({ where: { companyId: c, status: "PENDING", expiresAt: { gt: now } } }),
    prisma.team.count({ where: { companyId: c, deletedAt: null } }),
    prisma.project.groupBy({ by: ["status"], where: { companyId: c, deletedAt: null }, _count: { _all: true } }),
    prisma.task.count({ where: { ...liveTask, status: { not: "DONE" } } }),
    prisma.task.count({ where: { ...liveTask, status: { not: "DONE" }, dueDate: { lt: now } } }),
    prisma.task.count({ where: { ...liveTask, status: { not: "DONE" }, assigneeId: null } }),
    prisma.task.findMany({
      where: { ...liveTask, status: "DONE", completedAt: { gte: seriesStart } },
      select: { completedAt: true },
    }),
    // İş kayıtları: yalnızca tarih (adet için); başlık ve içerik okunmaz.
    prisma.workLog.findMany({
      where: { companyId: c, deletedAt: null, workDate: { gte: new Date(`${dayKey(seriesStart)}T00:00:00Z`) } },
      select: { workDate: true },
    }),
    prisma.meeting.count({ where: { companyId: c, deletedAt: null, startsAt: { gte: now, lt: addDays(now, 7) } } }),
    prisma.aIUsageLog.aggregate({
      where: { companyId: c, createdAt: { gte: monthStart }, cached: false, status: { in: ["SUCCESS", "ERROR"] } },
      _count: { _all: true },
      _sum: { estimatedCostUsd: true },
    }),
    prisma.aIUsageBudget.findUnique({ where: { companyId: c }, select: { aiEnabled: true, monthlyBudgetUsd: true } }),
    listAuditLogs(actor, { page: 1, pageSize: 6 }),
  ]);

  const series: { key: string; label: string; completedTasks: number; workLogs: number }[] = [];
  for (let i = 13; i >= 0; i--) {
    const day = addDays(today, -i);
    const key = dayKey(day);
    series.push({
      key,
      label: shortLabel.format(day),
      completedTasks: completedTasks.filter((t) => t.completedAt && dayKey(t.completedAt) === key).length,
      workLogs: workLogs.filter((l) => l.workDate.toISOString().slice(0, 10) === key).length,
    });
  }
  const byRole = Object.fromEntries(roleGroups.map((g) => [g.role, g._count._all])) as Partial<Record<Role, number>>;
  const projects = Object.fromEntries(projectGroups.map((g) => [g.status, g._count._all])) as Record<string, number>;
  const weekKey = dayKey(weekAgo);

  return {
    members: {
      active: roleGroups.reduce((s, g) => s + g._count._all, 0),
      disabled: disabledMembers,
      byRole,
      pendingInvitations,
    },
    teams,
    projects: { total: Object.values(projects).reduce((s, n) => s + n, 0), byStatus: projects },
    tasks: {
      open: openTasks,
      overdue: overdueTasks,
      unassigned: unassignedTasks,
      completedLast7Days: series.filter((d) => d.key >= weekKey).reduce((s, d) => s + d.completedTasks, 0),
    },
    workLogsLast7Days: series.filter((d) => d.key >= weekKey).reduce((s, d) => s + d.workLogs, 0),
    upcomingMeetings,
    ai: {
      enabled: budget?.aiEnabled ?? true,
      requestsThisMonth: aiMonth._count._all,
      /** Tablodaki model fiyatlarından hesaplanan TAHMİNİ maliyet (gerçek fatura değildir). */
      estimatedCostUsd: Number(aiMonth._sum.estimatedCostUsd ?? 0),
      monthlyBudgetUsd: Number(budget?.monthlyBudgetUsd ?? 0),
    },
    series,
    recentAudit: recentAudit.items,
  };
}

// ---------------------------------------------------------------------------
// Denetim kaydı
// ---------------------------------------------------------------------------

export type AuditItem = {
  id: string;
  action: string;
  label: string;
  detail: string | null;
  actor: { name: string; image: string | null } | null;
  ipAddress: string | null;
  createdAt: Date;
};

type AuditMeta = Record<string, unknown> & {
  from?: Record<string, unknown>;
  to?: Record<string, unknown>;
};

const str = (v: unknown) => (typeof v === "string" && v ? v : null);
const roleLabel = (v: unknown) => (typeof v === "string" && v in ROLE_LABELS ? ROLE_LABELS[v as Role] : null);

/** Kaydın okunabilir kısa açıklaması. Metadata hassas veri içermez (bkz. lib/audit.ts). */
function describe(action: string, meta: AuditMeta | null, memberName: string | null, invitationEmail: string | null): string | null {
  const m = meta ?? {};
  switch (action) {
    case "member.role-change":
      return [memberName, [roleLabel(m.from?.role), roleLabel(m.to?.role)].filter(Boolean).join(" → ")].filter(Boolean).join(": ") || null;
    case "member.job-title":
      return [memberName, str(m.to?.jobTitle) ?? "unvan kaldırıldı"].filter(Boolean).join(": ");
    case "member.disable":
    case "member.enable":
      return memberName;
    case "invitation.create":
      return [str(m.email), roleLabel(m.role)].filter(Boolean).join(" · ") || null;
    case "invitation.revoke":
      return invitationEmail;
    case "invitation.accept":
      return roleLabel(m.role);
    case "company.create":
      return str(m.name);
    case "company.update": {
      const fields = Object.keys(m.to ?? {}).map((k) => (k === "name" ? "ad" : k === "description" ? "açıklama" : k));
      return fields.length ? `Değişen: ${fields.join(", ")}` : null;
    }
    case "ai.budget-update": {
      const labels: Record<string, string> = {
        aiEnabled: "AI kullanımı",
        monthlyBudgetUsd: "aylık bütçe",
        perUserDailyRequests: "günlük istek limiti",
        perUserDailyTokens: "günlük token limiti",
        alertThresholdPercent: "uyarı eşiği",
      };
      const show = (k: string, v: unknown) =>
        k === "aiEnabled"
          ? v
            ? "açık"
            : "kapalı"
          : k === "monthlyBudgetUsd"
            ? fmt.usd(Number(v))
            : k === "alertThresholdPercent"
              ? `%${v}`
              : fmt.int(Number(v));
      const parts = Object.entries(m.to ?? {}).map(([k, v]) => `${labels[k] ?? k}: ${show(k, m.from?.[k])} → ${show(k, v)}`);
      return parts.join(" · ") || null;
    }
    case "ai.price-set": {
      const from = str(m.effectiveFrom);
      const head = [
        str(m.model),
        `1M token: girdi ${fmt.usdPrice(Number(m.input))} / çıktı ${fmt.usdPrice(Number(m.output))}`,
        from ? `${fmt.dateOnlyShort(`${from}T00:00:00Z`)} itibarıyla` : null,
      ];
      const tail = typeof m.recalculated === "number" && m.recalculated > 0 ? `${fmt.int(m.recalculated)} kaydın tahmini maliyeti yeniden hesaplandı` : null;
      return [...head, tail].filter(Boolean).join(" · ");
    }
    default:
      if (action.startsWith("team.")) {
        return [str(m.team) ?? str(m.name) ?? str(m.to?.name), str(m.member)].filter(Boolean).join(" · ") || null;
      }
      return null;
  }
}

export async function listAuditLogs(
  actor: Actor,
  { page = 1, pageSize = 25, category }: { page?: number; pageSize?: number; category?: AuditCategory },
) {
  assertCan(actor, "audit:read");
  const where: Prisma.AuditLogWhereInput = {
    companyId: actor.companyId,
    ...(category ? { action: { startsWith: `${category}.` } } : { OR: Object.keys(AUDIT_CATEGORIES).map((k) => ({ action: { startsWith: `${k}.` } })) }),
  };
  const safePage = Math.max(1, Math.min(page, 10_000));
  const [total, rows] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (safePage - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        action: true,
        entityType: true,
        entityId: true,
        metadata: true,
        ipAddress: true,
        createdAt: true,
        actor: { select: { name: true, image: true } },
      },
    }),
  ]);

  // Açıklamada gösterilecek çalışan adları ve davet e-postaları (yalnızca bu şirkete ait kayıtlar).
  const memberIds = rows.filter((r) => r.entityType === "CompanyMember" && r.entityId).map((r) => r.entityId!);
  const invitationIds = rows.filter((r) => r.action === "invitation.revoke" && r.entityId).map((r) => r.entityId!);
  const [members, invitations] = await Promise.all([
    memberIds.length
      ? prisma.companyMember.findMany({ where: { id: { in: memberIds }, companyId: actor.companyId }, select: { id: true, user: { select: { name: true } } } })
      : [],
    invitationIds.length
      ? prisma.invitation.findMany({ where: { id: { in: invitationIds }, companyId: actor.companyId }, select: { id: true, email: true } })
      : [],
  ]);
  const memberName = new Map(members.map((m) => [m.id, m.user.name]));
  const invitationEmail = new Map(invitations.map((i) => [i.id, i.email]));

  const items: AuditItem[] = rows.map((r) => ({
    id: r.id,
    action: r.action,
    label: auditActionLabel(r.action),
    detail: describe(
      r.action,
      r.metadata && typeof r.metadata === "object" && !Array.isArray(r.metadata) ? (r.metadata as AuditMeta) : null,
      r.entityId ? (memberName.get(r.entityId) ?? null) : null,
      r.entityId ? (invitationEmail.get(r.entityId) ?? null) : null,
    ),
    actor: r.actor,
    ipAddress: r.ipAddress,
    createdAt: r.createdAt,
  }));

  return { items, total, page: safePage, pageCount: Math.max(1, Math.ceil(total / pageSize)) };
}
