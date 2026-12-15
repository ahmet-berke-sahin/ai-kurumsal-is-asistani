import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CalendarDays, Plus } from "lucide-react";
import { EmptyState } from "@/components/feedback/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { MeetingFormDialog } from "@/components/meetings/meeting-form-dialog";
import { MeetingList } from "@/components/meetings/meeting-list";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { requirePageContext } from "@/lib/tenant/page";
import { cn } from "@/lib/utils";
import { listMeetings } from "@/services/meeting.service";
import { memberOptions, projectOptions } from "@/services/project.service";

export const metadata: Metadata = { title: "Toplantılar" };

export default function MeetingsPage({ searchParams }: PageProps<"/toplantilar">) {
  return (
    <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
      <Meetings searchParams={searchParams} />
    </Suspense>
  );
}

async function Meetings({ searchParams }: { searchParams: PageProps<"/toplantilar">["searchParams"] }) {
  const ctx = await requirePageContext();
  const { donem } = await searchParams;
  const when = donem === "gecmis" ? "past" : "upcoming";
  const [meetings, members, projects] = await Promise.all([listMeetings(ctx, { when }), memberOptions(ctx), projectOptions(ctx)]);

  const createButton = (
    <MeetingFormDialog members={members} projects={projects} currentUserId={ctx.userId} trigger={<Button><Plus />Yeni toplantı</Button>} />
  );

  return (
    <>
      <PageHeader title="Toplantılar" description="Düzenlediğiniz veya katılımcısı olduğunuz toplantılar." actions={createButton} />
      <nav aria-label="Dönem" className="mb-5 flex gap-1">
        {[["", "Yaklaşan"], ["gecmis", "Geçmiş"]].map(([key, label]) => (
          <Link
            key={key}
            href={key ? `/toplantilar?donem=${key}` : "/toplantilar"}
            aria-current={(donem ?? "") === key ? "page" : undefined}
            className={cn("rounded-full border px-3 py-1 text-sm transition-colors", (when === "past") === (key === "gecmis") ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted")}
          >
            {label}
          </Link>
        ))}
      </nav>
      {meetings.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title={when === "past" ? "Geçmiş toplantı yok" : "Yaklaşan toplantınız yok"}
          description="Toplantı oluşturup ekip arkadaşlarınızı katılımcı olarak ekleyin; notları ve kararları burada tutun."
          action={when === "upcoming" && createButton}
        />
      ) : (
        <MeetingList meetings={meetings} past={when === "past"} />
      )}
    </>
  );
}
