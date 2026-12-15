import type { Metadata } from "next";
import { Suspense } from "react";
import { InviteMemberForm } from "@/components/company/invite-member-form";
import { MemberActions } from "@/components/company/member-actions";
import { RevokeInvitationButton } from "@/components/company/revoke-invitation-button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { can, ROLE_LABELS } from "@/lib/permissions/roles";
import { requirePageContext } from "@/lib/tenant/page";
import { initials } from "@/lib/utils/initials";
import { listInvitations, listMembers } from "@/services/company.service";

export const metadata: Metadata = { title: "Çalışanlar" };

const dateFmt = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", year: "numeric" });

export default function MembersPage() {
  return (
    <div className="grid gap-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Çalışanlar</h1>
        <p className="mt-1 text-sm text-muted-foreground">Şirketinizin üyeleri, rolleri ve bekleyen davetler.</p>
      </div>
      <Suspense fallback={<Skeleton className="h-72 rounded-xl" />}>
        <MembersContent />
      </Suspense>
    </div>
  );
}

async function MembersContent() {
  const ctx = await requirePageContext("member:read");
  const isAdmin = can(ctx.role, "member:invite");
  const [members, invitations] = await Promise.all([
    listMembers(ctx),
    isAdmin ? listInvitations(ctx) : Promise.resolve([]),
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
            <InviteMemberForm />
          </CardContent>
        </Card>
      )}

      <Card className="gap-0 py-0">
        <CardHeader className="border-b py-4">
          <CardTitle className="text-base">Üyeler ({members.length})</CardTitle>
        </CardHeader>
        <ul className="divide-y">
          {members.map((m) => (
            <li key={m.id} className="flex items-center gap-3 px-6 py-3">
              <Avatar className="size-9">
                <AvatarFallback className="bg-secondary text-xs">{initials(m.user.name)}</AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">
                  {m.user.name}
                  {m.user.id === ctx.userId && <span className="ml-1.5 text-xs text-muted-foreground">(siz)</span>}
                </p>
                <p className="truncate text-xs text-muted-foreground">{m.user.email}</p>
              </div>
              <p className="hidden text-xs text-muted-foreground md:block">Katılım: {dateFmt.format(m.joinedAt)}</p>
              <Badge variant={m.role === "ADMIN" ? "default" : "secondary"}>{ROLE_LABELS[m.role]}</Badge>
              {m.status === "DISABLED" && <Badge variant="destructive">Devre dışı</Badge>}
              {isAdmin && m.user.id !== ctx.userId ? (
                <MemberActions memberId={m.id} role={m.role} status={m.status} />
              ) : (
                <span className="size-8" />
              )}
            </li>
          ))}
        </ul>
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
