"use client";

import { UserAvatar } from "@/components/layout/user-avatar";
import type { Task } from "@/components/tasks/types";
import { Checkbox } from "@/components/ui/checkbox";
import { PriorityLabel, StatusBadge } from "@/components/work/badges";
import { fmt } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Görev tablosu. Satıra tıklamak detayı açar; onay kutusu görevi tamamlar / geri alır. */
export function TaskTable({
  tasks,
  onOpen,
  onToggleDone,
  hideProject = false,
  now,
}: {
  tasks: Task[];
  onOpen: (task: Task) => void;
  onToggleDone: (task: Task, done: boolean) => void;
  hideProject?: boolean;
  now: number;
}) {
  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <table className="w-full text-sm">
        <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
          <tr>
            <th className="w-10 px-3 py-2.5"><span className="sr-only">Tamamlandı</span></th>
            <th className="px-2 py-2.5 font-medium">Görev</th>
            <th className="hidden px-3 py-2.5 font-medium md:table-cell">Sorumlu</th>
            <th className="hidden px-3 py-2.5 font-medium sm:table-cell">Öncelik</th>
            <th className="hidden px-3 py-2.5 font-medium lg:table-cell">Teslim</th>
            <th className="px-3 py-2.5 font-medium">Durum</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {tasks.map((t) => {
            const overdue = t.status !== "DONE" && t.dueDate && new Date(t.dueDate).getTime() < now;
            return (
              <tr key={t.id} className="cursor-pointer transition-colors hover:bg-muted/50" onClick={() => onOpen(t)}>
                <td className="px-3 py-3" onClick={(e) => e.stopPropagation()}>
                  <Checkbox
                    checked={t.status === "DONE"}
                    onCheckedChange={(c) => onToggleDone(t, c === true)}
                    aria-label={t.status === "DONE" ? `"${t.title}" görevini yeniden aç` : `"${t.title}" görevini tamamla`}
                  />
                </td>
                <td className="w-full max-w-0 px-2 py-3">
                  <button
                    type="button"
                    className={cn("block w-full truncate text-left font-medium outline-none focus-visible:underline", t.status === "DONE" && "text-muted-foreground line-through")}
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpen(t);
                    }}
                  >
                    {t.title}
                  </button>
                  {!hideProject && <span className="block truncate text-xs text-muted-foreground">{t.project?.name ?? "Projesiz"}</span>}
                </td>
                <td className="hidden px-3 py-3 whitespace-nowrap md:table-cell">
                  {t.assignee ? (
                    <span className="flex items-center gap-2">
                      <UserAvatar user={t.assignee} className="size-6 text-[9px]" />
                      <span className="truncate">{t.assignee.name}</span>
                    </span>
                  ) : (
                    <span className="text-muted-foreground">Atanmamış</span>
                  )}
                </td>
                <td className="hidden px-3 py-3 whitespace-nowrap sm:table-cell"><PriorityLabel priority={t.priority} /></td>
                <td className={cn("hidden px-3 py-3 whitespace-nowrap tabular-nums lg:table-cell", overdue ? "font-medium text-destructive" : "text-muted-foreground")}>
                  {t.dueDate ? fmt.dateShort(t.dueDate) : "—"}
                </td>
                <td className="px-3 py-3 whitespace-nowrap"><StatusBadge status={t.status} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
