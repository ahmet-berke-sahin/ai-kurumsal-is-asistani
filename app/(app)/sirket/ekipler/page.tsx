import type { Metadata } from "next";
import { Suspense } from "react";
import { Crown, FolderKanban, Plus, UsersRound } from "lucide-react";
import { AddTeamMemberDialog, TeamFormDialog, TeamMemberMenu, TeamMenu, type Candidate } from "@/components/company/team-actions";
import { EmptyState } from "@/components/feedback/empty-state";
import { UserAvatar } from "@/components/layout/user-avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { can, ROLE_LABELS } from "@/lib/permissions/roles";
import { requirePageContext } from "@/lib/tenant/page";
import { cn } from "@/lib/utils";
import { listTeams, teamCandidates, teamWorkload } from "@/services/team.service";

export const metadata: Metadata = { title: "Ekipler" };

export default function TeamsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-72 rounded-xl" />}>
      <Teams />
    </Suspense>
  );
}

async function Teams() {
  const ctx = await requirePageContext("task:read-team");
  const manage = can(ctx.role, "team:manage");
  const teams = await listTeams(ctx);
  const userIds = teams.flatMap((t) => t.members.map((m) => m.member.user.id));
  const [workload, activeMembers] = await Promise.all([
    teamWorkload(ctx, userIds),
    manage ? teamCandidates(ctx) : Promise.resolve([]),
  ]);

  const createButton = manage && (
    <TeamFormDialog
      trigger={
        <Button>
          <Plus />
          Yeni ekip
        </Button>
      }
    />
  );

  return (
    <>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          {manage
            ? "Ekipleri oluşturun, çalışanları ekleyin ve ekip liderlerini belirleyin."
            : "Lideri olduğunuz ekipler ve üyelerinin görev durumu."}
        </p>
        {createButton}
      </div>

      {teams.length === 0 ? (
        <EmptyState
          icon={UsersRound}
          title={manage ? "Henüz ekip yok" : "Lideri olduğunuz bir ekip yok"}
          description={
            manage
              ? "Ekip oluşturduğunuzda ekip liderleri, üyelerin görevlerini görebilir ve ekip raporu oluşturabilir."
              : "Ekip liderliğini şirket yöneticisi atar. Atandığınızda ekibiniz burada görünür."
          }
          action={createButton || undefined}
        />
      ) : (
        teams.map((team) => {
          const memberIds = new Set(team.members.map((m) => m.member.id));
          const candidates: Candidate[] = activeMembers
            .filter((m) => !memberIds.has(m.id))
            .map((m) => ({ id: m.id, name: m.user.name, role: m.role }));
          return (
            <Card key={team.id} className="gap-0 py-0">
              <CardHeader className="flex flex-col gap-3 border-b py-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <CardTitle className="text-base">{team.name}</CardTitle>
                  <CardDescription className="mt-1">
                    {team.description && <span className="block">{team.description}</span>}
                    <span className="mt-1 inline-flex items-center gap-3 whitespace-nowrap text-xs">
                      <span className="inline-flex items-center gap-1">
                        <UsersRound className="size-3.5" />
                        {team.members.length} üye
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <FolderKanban className="size-3.5" />
                        {team._count.projects} proje
                      </span>
                    </span>
                  </CardDescription>
                </div>
                {manage && (
                  <div className="flex shrink-0 items-center gap-2">
                    <AddTeamMemberDialog teamId={team.id} teamName={team.name} candidates={candidates} />
                    <TeamMenu team={team} projectCount={team._count.projects} />
                  </div>
                )}
              </CardHeader>
              {team.members.length === 0 ? (
                <p className="px-6 py-4 text-sm text-muted-foreground">Bu ekipte henüz çalışan yok.</p>
              ) : (
                <ul className="divide-y">
                  <li className="hidden grid-cols-[minmax(0,1fr)_repeat(3,5.5rem)_2rem] gap-3 px-6 py-2 text-xs text-muted-foreground md:grid">
                    <span>Çalışan</span>
                    <span className="text-right">Açık görev</span>
                    <span className="text-right">Geciken</span>
                    <span className="text-right">Son 7 gün</span>
                    <span />
                  </li>
                  {team.members.map(({ isLead, member }) => {
                    const w = workload.get(member.user.id);
                    const disabled = member.status === "DISABLED";
                    return (
                      <li
                        key={member.id}
                        className={cn("grid grid-cols-[minmax(0,1fr)_2rem] items-center gap-3 px-6 py-3 md:grid-cols-[minmax(0,1fr)_repeat(3,5.5rem)_2rem]", disabled && "opacity-60")}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <UserAvatar user={member.user} className="size-8" />
                          <div className="min-w-0">
                            <p className="flex items-center gap-1.5 truncate text-sm font-medium">
                              {member.user.name}
                              {isLead && (
                                <Badge variant="secondary" className="gap-1 font-normal">
                                  <Crown className="size-3" />
                                  Lider
                                </Badge>
                              )}
                              {disabled && <Badge variant="outline" className="font-normal">Devre dışı</Badge>}
                            </p>
                            <p className="truncate text-xs text-muted-foreground">
                              {member.jobTitle ?? ROLE_LABELS[member.role]}
                              <span className="md:hidden">
                                {w && ` · ${w.openTasks} açık · ${w.overdueTasks} geciken · ${w.completedLast7Days} tamamlanan (7 gün)`}
                              </span>
                            </p>
                          </div>
                        </div>
                        <span className="hidden text-right text-sm tabular-nums md:block">{w?.openTasks ?? 0}</span>
                        <span className={cn("hidden text-right text-sm tabular-nums md:block", w?.overdueTasks && "font-medium text-destructive")}>{w?.overdueTasks ?? 0}</span>
                        <span className="hidden text-right text-sm tabular-nums md:block">{w?.completedLast7Days ?? 0}</span>
                        {manage ? (
                          <TeamMemberMenu teamId={team.id} memberId={member.id} name={member.user.name} role={member.role} isLead={isLead} />
                        ) : (
                          <span />
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          );
        })
      )}
      <p className="text-xs text-muted-foreground">
        Görev sayıları ekip üyelerine atanmış görevlerden hesaplanır. İş kayıtlarının içerikleri ve özel notlar ekip görünümünde yer almaz.
      </p>
    </>
  );
}
