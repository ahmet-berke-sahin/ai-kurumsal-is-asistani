import type { Prisma } from "@/lib/generated/prisma/client";
import { prisma } from "@/lib/db/prisma";

type Db = Prisma.TransactionClient | typeof prisma;

export type ActivityEntry = {
  companyId: string;
  actorId: string;
  entityType: "Project" | "Task" | "WorkLog" | "Meeting" | "Note";
  entityId: string;
  action: string;
  /** Değişen alanlar: { alan: [eski, yeni] }. Hassas veri koymayın. */
  changes?: Prisma.InputJsonValue;
};

/** Görev/proje geçmişi için etkinlik kaydı. Transaction içinde de çağrılabilir. */
export async function logActivity(entry: ActivityEntry, db: Db = prisma) {
  await db.activityLog.create({ data: entry });
}

/** İki nesne arasında değişen alanları { alan: [eski, yeni] } olarak döndürür. */
export function diff<T extends Record<string, unknown>>(before: T, patch: Partial<T>): Record<string, Prisma.InputJsonValue> {
  const out: Record<string, Prisma.InputJsonValue> = {};
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) continue;
    const old = before[key];
    const a = old instanceof Date ? old.toISOString() : old;
    const b = value instanceof Date ? value.toISOString() : value;
    if (JSON.stringify(a) !== JSON.stringify(b)) out[key] = [(a ?? null) as Prisma.InputJsonValue, (b ?? null) as Prisma.InputJsonValue];
  }
  return out;
}
