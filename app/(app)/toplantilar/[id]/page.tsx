import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, CalendarClock, FolderKanban, MapPin, Pencil, UserRound } from "lucide-react";
import { UserAvatar } from "@/components/layout/user-avatar";
import { DeleteMeetingButton, MeetingAISummary, MeetingDecisions, MeetingNotes, MeetingTasks } from "@/components/meetings/meeting-detail-client";
import { aiAccess } from "@/services/ai/access";
import { MeetingFormDialog } from "@/components/meetings/meeting-form-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { AppError } from "@/lib/errors";
import { fmt } from "@/lib/format";
import { can } from "@/lib/permissions/roles";
import { requirePageContext } from "@/lib/tenant/page";
import { getMeeting } from "@/services/meeting.service";
import { memberOptions, projectOptions } from "@/services/project.service";

export const metadata: Metadata = { title: "Toplantı detayı" };

export default function MeetingDetailPage(props: PageProps<"/toplantilar/[id]">) {
  return (
    <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
      <MeetingDetail {...props} />
    </Suspense>
  );
}

async function MeetingDetail({ params }: PageProps<"/toplantilar/[id]">) {
  const ctx = await requirePageContext();
  const { id } = await params;
  let meeting;
  try {
    meeting = await getMeeting(ctx, id);
  } catch (err) {
    if (err instanceof AppError && err.code === "NOT_FOUND") notFound();
    throw err;
  }
  const [members, projects, ai] = await Promise.all([memberOptions(ctx), projectOptions(ctx), aiAccess(ctx)]);
  const { isPast } = meeting;
  const taskCtx = { currentUserId: ctx.userId, canAssign: can(ctx.role, "task:assign"), members, projects };

  return (
    <div className="grid grid-cols-1 gap-6">
      <div>
        <Link href={isPast ? "/toplantilar?donem=gecmis" : "/toplantilar"} className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" />
          Toplantılar
        </Link>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-2xl font-semibold tracking-tight">{meeting.title}</h2>
              {isPast && <Badge variant="secondary">Tamamlandı</Badge>}
            </div>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <CalendarClock className="size-4" />
                {/* Tek metin öğesi: flex boşluğu virgülün önüne girmesin. */}
                <span>
                  {fmt.weekday(meeting.startsAt)}, {fmt.time(meeting.startsAt)}
                  {meeting.endsAt && `–${fmt.time(meeting.endsAt)}`}
                </span>
              </span>
              {meeting.location && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="size-4" />
                  {meeting.location}
                </span>
              )}
              {meeting.project && (
                <Link href={`/projeler/${meeting.project.id}`} className="inline-flex items-center gap-1.5 hover:text-foreground hover:underline">
                  <FolderKanban className="size-4" />
                  {meeting.project.name}
                </Link>
              )}
              {meeting.organizer && (
                <span className="inline-flex items-center gap-1.5">
                  <UserRound className="size-4" />
                  Düzenleyen: {meeting.organizer.name}
                </span>
              )}
            </div>
          </div>
          {meeting.canManage && (
            <div className="flex shrink-0 gap-2">
              <MeetingFormDialog
                meeting={meeting}
                members={members}
                projects={projects}
                currentUserId={ctx.userId}
                trigger={<Button variant="outline"><Pencil />Düzenle</Button>}
              />
              <DeleteMeetingButton meetingId={meeting.id} title={meeting.title} />
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="grid min-w-0 content-start gap-6">
          {meeting.description && (
            <Card className="gap-3">
              <CardHeader><CardTitle className="text-sm">Gündem</CardTitle></CardHeader>
              <CardContent><p className="text-sm whitespace-pre-line">{meeting.description}</p></CardContent>
            </Card>
          )}
          <Card className="gap-3">
            <CardHeader><CardTitle className="text-sm">AI özeti</CardTitle></CardHeader>
            <CardContent>
              <MeetingAISummary
                meetingId={meeting.id}
                summary={meeting.aiSummary}
                decisions={meeting.decisions}
                canManage={meeting.canManage}
                ctx={taskCtx}
                projectId={meeting.project?.id ?? null}
                ai={ai}
              />
            </CardContent>
          </Card>
          <Card className="gap-3">
            <CardHeader><CardTitle className="text-sm">Alınan kararlar</CardTitle></CardHeader>
            <CardContent><MeetingDecisions meetingId={meeting.id} decisions={meeting.decisions} canManage={meeting.canManage} /></CardContent>
          </Card>
          <Card className="gap-3">
            <CardHeader><CardTitle className="text-sm">Toplantı notları</CardTitle></CardHeader>
            <CardContent>
              <MeetingNotes meetingId={meeting.id} notes={meeting.notes} currentUserId={ctx.userId} isAdmin={can(ctx.role, "project:update-any")} />
            </CardContent>
          </Card>
          <Card className="gap-3">
            <CardHeader><CardTitle className="text-sm">Aksiyonlar (görevler)</CardTitle></CardHeader>
            <CardContent><MeetingTasks meetingId={meeting.id} tasks={meeting.tasks} ctx={taskCtx} projectId={meeting.project?.id ?? null} /></CardContent>
          </Card>
        </div>
        <Card className="gap-3 self-start">
          <CardHeader><CardTitle className="text-sm">Katılımcılar ({meeting.participants.length})</CardTitle></CardHeader>
          <CardContent>
            <ul className="grid gap-2.5">
              {meeting.participants.map((p) => (
                <li key={p.id} className="flex items-center gap-2.5 text-sm">
                  <UserAvatar user={p} className="size-7 text-[10px]" />
                  <span className="truncate">{p.name}</span>
                  {p.id === meeting.organizer?.id && <Badge variant="secondary" className="ml-auto text-[10px]">Düzenleyen</Badge>}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
