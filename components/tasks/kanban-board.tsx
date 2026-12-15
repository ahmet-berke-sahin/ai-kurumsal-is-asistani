"use client";

import { useId, useState } from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCorners,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { CalendarClock, MoreHorizontal } from "lucide-react";
import { UserAvatar } from "@/components/layout/user-avatar";
import type { Task } from "@/components/tasks/types";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { PriorityLabel } from "@/components/work/badges";
import { fmt } from "@/lib/format";
import { TASK_STATUS, type TaskStatusKey } from "@/lib/labels";
import { cn } from "@/lib/utils";

const COLUMNS: TaskStatusKey[] = ["TODO", "IN_PROGRESS", "WAITING", "DONE"];
const COLUMN_ACCENT: Record<TaskStatusKey, string> = {
  TODO: "bg-muted-foreground/40",
  IN_PROGRESS: "bg-chart-1",
  WAITING: "bg-warning",
  DONE: "bg-success",
};

/**
 * Kanban panosu.
 * Kartlar sütunlar arasında sürüklenebilir (fare, dokunmatik, klavye). Bir kartın üstüne
 * bırakmak onun önüne yerleştirir; boş alana bırakmak sütunun sonuna ekler. Yeni sıra,
 * komşu kartların pozisyonlarının ortalaması olarak hesaplanır (yalnızca taşınan kart güncellenir).
 * Sürükleyemeyenler için her kartta "Taşı" menüsü vardır.
 */
export function KanbanBoard({
  tasks,
  onOpen,
  onMove,
  now,
}: {
  tasks: Task[];
  onOpen: (task: Task) => void;
  onMove: (task: Task, status: TaskStatusKey, position: number) => void;
  now: number;
}) {
  const [activeId, setActiveId] = useState<string | null>(null);
  // Sabit kimlik: dnd-kit'in erişilebilirlik ID'leri sunucu ve istemcide aynı olur (hydration uyumu).
  const dndId = useId();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor),
  );

  const byColumn = (status: TaskStatusKey) => tasks.filter((t) => t.status === status).sort((a, b) => a.position - b.position);
  const active = tasks.find((t) => t.id === activeId) ?? null;

  function positionFor(status: TaskStatusKey, beforeId: string | null, movingId: string) {
    const column = byColumn(status).filter((t) => t.id !== movingId);
    if (!beforeId) return (column.at(-1)?.position ?? 0) + 1024;
    const index = column.findIndex((t) => t.id === beforeId);
    if (index === -1) return (column.at(-1)?.position ?? 0) + 1024;
    const next = column[index].position;
    const prev = index > 0 ? column[index - 1].position : next - 2048;
    return (prev + next) / 2;
  }

  function moveTo(task: Task, status: TaskStatusKey, beforeId: string | null = null) {
    if (beforeId === task.id) return;
    onMove(task, status, positionFor(status, beforeId, task.id));
  }

  function onDragEnd(event: DragEndEvent) {
    setActiveId(null);
    const task = tasks.find((t) => t.id === event.active.id);
    const overId = event.over?.id ? String(event.over.id) : null;
    if (!task || !overId) return;
    if (overId.startsWith("col:")) return moveTo(task, overId.slice(4) as TaskStatusKey);
    const overTask = tasks.find((t) => t.id === overId.slice(5));
    if (overTask) moveTo(task, overTask.status, overTask.id);
  }

  return (
    <DndContext
      id={dndId}
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={(e: DragStartEvent) => setActiveId(String(e.active.id))}
      onDragCancel={() => setActiveId(null)}
      onDragEnd={onDragEnd}
      accessibility={{
        screenReaderInstructions: { draggable: "Kartı taşımak için boşluk tuşuna basın, ok tuşlarıyla hareket ettirin, bırakmak için tekrar boşluk tuşuna basın." },
      }}
    >
      <div className="-mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0 xl:grid xl:grid-cols-4">
        {COLUMNS.map((status) => (
          <Column key={status} status={status} count={byColumn(status).length}>
            {byColumn(status).map((t) => (
              <DraggableCard key={t.id} task={t} now={now} onOpen={onOpen} onMoveTo={(s) => moveTo(t, s)} dimmed={t.id === activeId} />
            ))}
          </Column>
        ))}
      </div>
      <DragOverlay dropAnimation={null}>{active && <CardBody task={active} now={now} className="rotate-2 shadow-xl" />}</DragOverlay>
    </DndContext>
  );
}

function Column({ status, count, children }: { status: TaskStatusKey; count: number; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: `col:${status}` });
  return (
    <section
      ref={setNodeRef}
      aria-label={`${TASK_STATUS[status].label} sütunu`}
      className={cn("flex min-h-64 w-72 shrink-0 snap-start flex-col rounded-xl bg-muted/50 p-2 transition-colors xl:w-auto", isOver && "bg-accent")}
    >
      <header className="flex items-center gap-2 px-2 pt-1 pb-3">
        <span className={cn("size-2 rounded-full", COLUMN_ACCENT[status])} aria-hidden />
        <h3 className="text-sm font-semibold">{TASK_STATUS[status].label}</h3>
        <span className="ml-auto rounded-full bg-background px-2 text-xs text-muted-foreground tabular-nums">{count}</span>
      </header>
      <div className="flex flex-1 flex-col gap-2">
        {children}
        {count === 0 && <p className="rounded-lg border border-dashed px-3 py-6 text-center text-xs text-muted-foreground">Görevi buraya sürükleyin</p>}
      </div>
    </section>
  );
}

function DraggableCard({
  task,
  now,
  onOpen,
  onMoveTo,
  dimmed,
}: {
  task: Task;
  now: number;
  onOpen: (task: Task) => void;
  onMoveTo: (status: TaskStatusKey) => void;
  dimmed: boolean;
}) {
  const drag = useDraggable({ id: task.id });
  const drop = useDroppable({ id: `card:${task.id}` });
  return (
    <div
      ref={(node) => {
        drag.setNodeRef(node);
        drop.setNodeRef(node);
      }}
      className={cn("relative", drop.isOver && !dimmed && "before:absolute before:-top-1.5 before:right-1 before:left-1 before:h-0.5 before:rounded before:bg-primary")}
    >
      <CardBody
        task={task}
        now={now}
        className={cn("cursor-grab touch-manipulation active:cursor-grabbing", dimmed && "opacity-40")}
        dragProps={{ ...drag.listeners, ...drag.attributes }}
        onOpen={() => onOpen(task)}
        menu={
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="size-7 text-muted-foreground" aria-label="Görev işlemleri" onPointerDown={(e) => e.stopPropagation()}>
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => onOpen(task)}>Detayı aç</DropdownMenuItem>
              <DropdownMenuLabel className="text-xs text-muted-foreground">Taşı</DropdownMenuLabel>
              {COLUMNS.filter((s) => s !== task.status).map((s) => (
                <DropdownMenuItem key={s} onSelect={() => onMoveTo(s)}>
                  {TASK_STATUS[s].label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        }
      />
    </div>
  );
}

function CardBody({
  task,
  now,
  className,
  dragProps,
  onOpen,
  menu,
}: {
  task: Task;
  now: number;
  className?: string;
  dragProps?: Record<string, unknown>;
  onOpen?: () => void;
  menu?: React.ReactNode;
}) {
  const overdue = task.status !== "DONE" && task.dueDate && new Date(task.dueDate).getTime() < now;
  return (
    <article {...dragProps} onClick={onOpen} className={cn("rounded-lg border bg-card p-3 shadow-xs", className)}>
      <div className="flex items-start gap-2">
        <p className={cn("flex-1 text-sm leading-snug font-medium", task.status === "DONE" && "text-muted-foreground line-through")}>{task.title}</p>
        {menu}
      </div>
      {task.project && <p className="mt-1 truncate text-xs text-muted-foreground">{task.project.name}</p>}
      <div className="mt-3 flex items-center gap-2">
        <PriorityLabel priority={task.priority} />
        {task.dueDate && (
          <span className={cn("inline-flex items-center gap-1 text-xs tabular-nums", overdue ? "font-medium text-destructive" : "text-muted-foreground")}>
            <CalendarClock className="size-3" />
            {fmt.dateShort(task.dueDate)}
          </span>
        )}
        {task.assignee && <UserAvatar user={task.assignee} className="ml-auto size-6 text-[9px]" />}
      </div>
    </article>
  );
}
