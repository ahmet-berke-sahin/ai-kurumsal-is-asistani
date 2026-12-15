import Link from "next/link";
import { ListChecks, MapPin, MessageSquareText, Users } from "lucide-react";
import { UserAvatar } from "@/components/layout/user-avatar";
import { fmt } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { listMeetings } from "@/services/meeting.service";

type Meeting = Awaited<ReturnType<typeof listMeetings>>[number];

/** Toplantı listesi (sunucu bileşeni). Satırlar detay sayfasına gider. */
export function MeetingList({ meetings, past = false }: { meetings: Meeting[]; past?: boolean }) {
  return (
    <ul className="divide-y rounded-xl border bg-card">
      {meetings.map((m) => {
        const [day, month] = fmt.dateShort(m.startsAt).split(" ");
        return (
          <li key={m.id}>
            <Link href={`/toplantilar/${m.id}`} className="flex gap-4 px-4 py-3.5 transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none">
              <div className={cn("grid w-14 shrink-0 place-items-center rounded-lg py-2", past ? "bg-muted text-muted-foreground" : "bg-accent text-accent-foreground")}>
                <span className="text-[10px] uppercase">{month}</span>
                <span className="text-lg leading-none font-semibold">{day}</span>
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{m.title}</p>
                <p className="truncate text-sm text-muted-foreground">
                  {fmt.weekday(m.startsAt)} · {fmt.time(m.startsAt)}
                  {m.endsAt && `–${fmt.time(m.endsAt)}`}
                  {m.project && ` · ${m.project.name}`}
                </p>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <Users className="size-3.5" />
                    {m.participants.length} katılımcı
                  </span>
                  {m.location && (
                    <span className="inline-flex min-w-0 items-center gap-1">
                      <MapPin className="size-3.5 shrink-0" />
                      <span className="truncate">{m.location}</span>
                    </span>
                  )}
                  {m._count.notes > 0 && (
                    <span className="inline-flex items-center gap-1">
                      <MessageSquareText className="size-3.5" />
                      {m._count.notes} not
                    </span>
                  )}
                  {m._count.tasks > 0 && (
                    <span className="inline-flex items-center gap-1">
                      <ListChecks className="size-3.5" />
                      {m._count.tasks} görev
                    </span>
                  )}
                </div>
              </div>
              <div className="hidden -space-x-1.5 self-center sm:flex">
                {m.participants.slice(0, 4).map((p) => (
                  <UserAvatar key={p.id} user={p} className="size-7 text-[10px] ring-2 ring-card" />
                ))}
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
