import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { auth } from "@/lib/auth/auth";
import { prisma } from "@/lib/db/prisma";
import { Errors } from "@/lib/errors";

/**
 * Data Access Layer — oturum okuma.
 *
 * Oturum, çerezdeki token üzerinden veritabanından doğrulanır.
 * `cache` sayesinde aynı istek içinde birden çok çağrı tek sorguya iner.
 */
export const getSession = cache(async () => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;

  // Silinmiş (soft delete) hesaplar oturum açamaz.
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { deletedAt: true },
  });
  if (!user || user.deletedAt) return null;

  return session;
});

export type CurrentSession = NonNullable<Awaited<ReturnType<typeof getSession>>>;

/** Oturum yoksa UNAUTHENTICATED hatası fırlatır (API'lerde kullanılır). */
export async function requireSession(): Promise<CurrentSession> {
  const session = await getSession();
  if (!session) throw Errors.unauthenticated();
  return session;
}
