import type { Metadata } from "next";
import { isDemoLockedCompany } from "@/lib/demo/guard";
import { DemoLock, DemoNotice } from "@/components/demo/demo-lock";
import { Suspense } from "react";
import { Crown, SearchX } from "lucide-react";
import { InviteMemberForm } from "@/components/company/invite-member-form";
import { MemberActions } from "@/components/company/member-actions";
import { MemberFilters } from "@/components/company/member-filters";
import { RevokeInvitationButton } from "@/components/company/revoke-invitation-button";
import { EmptyState } from "@/components/feedback/empty-state";
import { UserAvatar } from "@/components/layout/user-avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { can, ROLE_LABELS, ROLES, type Role } from "@/lib/permissions/roles";
import { requirePageContext } from "@/lib/tenant/page";
import { listInvitations, listMembers, type MemberFilters as Filters } from "@/services/company.service";

export const metadata: Metadata = { title: "Çalışanlar" };

const dateFmt = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Istanbul" });

export default function MembersPage(props: PageProps<"/sirket/calisanlar">) {
  return (
    <Suspense fallback={<Skeleton className="h-72 rounded-xl" />}>
      <MembersContent {...props} />
    </Suspense>
  );
}

function parseFilters(sp: Record<string, string | string[] | undefined>): Filters {
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const role = one("rol");
  const status = one("durum");
  return {
    q: one("ara"),
    role: ROLES.includes(role as Role) ? (role as Role) : undefined,
    status: status === "ACTIVE" || status === "DISABLED" ? status : undefined,
  };
}

async function MembersContent({ searchParams }: PageProps<"/sirket/calisanlar">) {
  const ctx = await requirePageContext("member:read");
  const isAdmin = can(ctx.role, "member:invite");
  const filters = parseFilters(await searchParams);
  const filtered = Boolean(filters.q || filters.role || filters.status);
  const [members, invitations, locked] = await Promise.all([
    listMembers(ctx, filters),
    isAdmin ? listInvitations(ctx) : Promise.resolve([]),
    isDemoLockedCompany(ctx.companyId),
  ]);

  return (
    <>
      {isAdmin && (
        <Card>
          <CardHeader>
            <CardTitle>Çalışan davet et</CardTitle>
            <CardDescription>Davet bağlantısı yalnızca belirttiğiniz e-posta adresiyle kayıtlı hesapta çalışır.</CardDescription>
          </CardHeader>
          <CardContent>
            <DemoLock locked={locked} message="Demoda yeni kayıt kapalı olduğu için davet oluşturulamaz. Gerçek kurulumda davet bağlantısı burada üretilir.">
              <InviteMemberForm />
            </DemoLock>
          </CardContent>
        </Card>
      )}

      <Card className="gap-0 py-0">
        <CardHeader className="grid gap-3 border-b py-4">
          <CardTitle className="text-base">
            {filtered ? `Sonuçlar (${members.length})` : `Üyeler (${members.length})`}
          </CardTitle>
          <MemberFilters />
          {isAdmin && locked && (
            <DemoNotice>Demo çalışanlarının rolü, durumu ve unvanı değiştirilemez: her ziyaretçi aynı rolleri deneyebilsin diye.</DemoNotice>
          )}
        </CardHeader>
        {members.length === 0 ? (
          <EmptyState icon={SearchX} compact title="Eşleşen çalışan yok" description="Arama veya filtreleri değiştirin." />
        ) : (
          <ul className="divide-y">
            {members.map((m) => {
              const self = m.user.id === ctx.userId;
              const title = m.jobTitle ?? m.user.jobTitle;
              return (
                <li key={m.id} className="flex items-center gap-3 px-6 py-3">
                  <UserAvatar user={m.user} className="size-9" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {m.user.name}
                      {self && <span className="ml-1.5 text-xs font-normal text-muted-foreground">(siz)</span>}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {[title, m.user.email].filter(Boolean).join(" · ")}
                    </p>
                    {m.teamMembers.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {m.teamMembers.map((t) => (
                          <Badge key={t.team.id} variant="outline" className="gap-1 px-1.5 py-0 text-[11px] font-normal">
                            {t.isLead && <Crown className="size-3" aria-label="Ekip lideri" />}
                            {t.team.name}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                  <p className="hidden text-xs text-muted-foreground lg:block">Katılım: {dateFmt.format(m.joinedAt)}</p>
                  <div className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center">
                    <Badge variant={m.role === "ADMIN" ? "default" : "secondary"}>{ROLE_LABELS[m.role]}</Badge>
                    {m.status === "DISABLED" && <Badge variant="destructive">Devre dışı</Badge>}
                  </div>
                  {isAdmin && !locked ? (
                    <MemberActions memberId={m.id} name={m.user.name} role={m.role} status={m.status} jobTitle={m.jobTitle} self={self} />
                  ) : (
                    <span className="size-8 shrink-0" />
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {isAdmin && invitations.length > 0 && (
        <Card className="gap-0 py-0">
          <CardHeader className="border-b py-4">
            <CardTitle className="text-base">Bekleyen davetler ({invitations.length})</CardTitle>
          </CardHeader>
          <ul className="divide-y">
            {invitations.map((inv) => (
              <li key={inv.id} className="flex items-center gap-3 px-6 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{inv.email}</p>
                  <p className="text-xs text-muted-foreground">
                    {inv.invitedBy?.name ? `${inv.invitedBy.name} · ` : ""}Son geçerlilik {dateFmt.format(inv.expiresAt)}
                  </p>
                </div>
                <Badge variant="secondary">{ROLE_LABELS[inv.role]}</Badge>
                <RevokeInvitationButton invitationId={inv.id} />
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
