import type { Prisma } from "@/lib/generated/prisma/client";
import { prisma } from "@/lib/db/prisma";

type Db = Prisma.TransactionClient | typeof prisma;

export type AuditEntry = {
  companyId?: string | null;
  actorId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  /** Hassas veri (parola, token, API anahtarı) KOYMAYIN. */
  metadata?: Prisma.InputJsonValue;
  ipAddress?: string | null;
  userAgent?: string | null;
};

/** Önemli yönetim işlemlerini AuditLog tablosuna yazar. Transaction içinde de çağrılabilir. */
export async function writeAudit(entry: AuditEntry, db: Db = prisma) {
  await db.auditLog.create({
    data: {
      companyId: entry.companyId ?? null,
      actorId: entry.actorId ?? null,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId ?? null,
      metadata: entry.metadata,
      ipAddress: entry.ipAddress ?? null,
      userAgent: entry.userAgent?.slice(0, 255) ?? null,
    },
  });
}
