"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { CalendarDays, ClipboardList, History, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { FormField, fieldErrors } from "@/components/forms/form-field";
import { relativeTime } from "@/components/notifications/notification-meta";
import type { Task, TaskContext } from "@/components/tasks/types";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmDelete } from "@/components/work/confirm-delete";
import { EnumSelect, OptionSelect } from "@/components/work/option-select";
import { api } from "@/lib/api/client";
import { fmt } from "@/lib/format";
import { PRIORITY_LABELS, TASK_STATUS_LABELS, type PriorityKey, type TaskStatusKey } from "@/lib/labels";
import { toDateInput } from "@/lib/utils/dates";
import { taskUpdateSchema } from "@/lib/validations/work";

type Activity = { id: string; action: string; changes: Record<string, [unknown, unknown]> | null; createdAt: string; actor: { name: string } | null };

const FIELD_LABELS: Record<string, string> = {
  title: "başlığı",
  description: "açıklamayı",
  status: "durumu",
  priority: "önceliği",
  dueDate: "teslim tarihini",
  assigneeId: "sorumluyu",
  projectId: "projeyi",
};

function describeActivity(a: Activity) {
  if (a.action === "created") return "görevi oluşturdu";
  if (a.action === "deleted") return "görevi sildi";
  const fields = Object.keys(a.changes ?? {});
  if (fields.length === 1 && fields[0] === "status") {
    const to = (a.changes!.status[1] as TaskStatusKey) ?? "TODO";
    return `durumu "${TASK_STATUS_LABELS[to]}" yaptı`;
  }
  return `${fields.map((f) => FIELD_LABELS[f] ?? f).join(", ")} değiştirdi`;
}

/** Görev detayı: düzenleme formu, bağlantılar ve geçmiş. */
export function TaskSheet({
  task,
  ctx,
  onClose,
  onChanged,
  onDeleted,
}: {
  task: Task | null;
  ctx: TaskContext;
  onClose: () => void;
  onChanged: (task: Task) => void;
  onDeleted: (id: string) => void;
}) {
  return (
    <Sheet open={Boolean(task)} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full gap-0 overflow-y-auto sm:max-w-lg">
        {task && <TaskDetail key={task.id} task={task} ctx={ctx} onChanged={onChanged} onDeleted={onDeleted} onClose={onClose} />}
      </SheetContent>
    </Sheet>
  );
}

function TaskDetail({
  task,
  ctx,
  onChanged,
  onDeleted,
  onClose,
}: {
  task: Task;
  ctx: TaskContext;
  onChanged: (task: Task) => void;
  onDeleted: (id: string) => void;
  onClose: () => void;
}) {
  const router = useRouter();
  const [status, setStatus] = useState<TaskStatusKey>(task.status);
  const [priority, setPriority] = useState<PriorityKey>(task.priority);
  const [assigneeId, setAssigneeId] = useState<string | null>(task.assignee?.id ?? null);
  const [projectId, setProjectId] = useState<string | null>(task.project?.id ?? null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const [activity, setActivity] = useState<Activity[] | null>(null);

  useEffect(() => {
    let active = true;
    api<Activity[]>(`/api/tasks/${task.id}/activity`)
      .then((a) => active && setActivity(a))
      .catch(() => active && setActivity([]));
    return () => {
      active = false;
    };
  }, [task.id, task.updatedAt]);

  // Atama yetkisi yoksa yalnızca mevcut sorumlu ve kendisi seçilebilir.
  const assigneeOptions = ctx.canAssign
    ? ctx.members
    : ctx.members.filter((m) => m.id === ctx.currentUserId || m.id === task.assignee?.id);
  const projectOptions =
    task.project && !ctx.projects.some((p) => p.id === task.project!.id) ? [task.project, ...ctx.projects] : ctx.projects;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const parsed = taskUpdateSchema.safeParse({
      title: data.get("title"),
      description: data.get("description"),
      dueDate: data.get("dueDate"),
      status,
      priority,
      assigneeId,
      projectId,
    });
    if (!parsed.success) return setErrors(fieldErrors(parsed.error.issues));
    setErrors({});

    // Yalnızca değişen alanları gönder: geçmiş kaydı temiz kalır, saat bilgisi gereksiz yere değişmez.
    const original = {
      title: task.title,
      description: task.description ?? null,
      dueDate: toDateInput(task.dueDate) || null,
      status: task.status,
      priority: task.priority,
      assigneeId: task.assignee?.id ?? null,
      projectId: task.project?.id ?? null,
    };
    const patch = Object.fromEntries(
      Object.entries(parsed.data).filter(([k, v]) => v !== undefined && v !== original[k as keyof typeof original]),
    );
    if (Object.keys(patch).length === 0) return toast.info("Değişiklik yok.");

    setPending(true);
    try {
      const updated = await api<Task>(`/api/tasks/${task.id}`, { method: "PATCH", body: patch });
      onChanged(updated);
      toast.success("Görev güncellendi.");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Görev güncellenemedi.");
    } finally {
      setPending(false);
    }
  }

  async function remove() {
    try {
      await api(`/api/tasks/${task.id}`, { method: "DELETE" });
      toast.success("Görev silindi.");
      onDeleted(task.id);
      onClose();
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Görev silinemedi.");
      throw err;
    }
  }

  return (
    <>
      <SheetHeader className="border-b">
        <SheetTitle>Görev detayı</SheetTitle>
        <SheetDescription>
          {task.creator ? `${task.creator.name} oluşturdu · ` : ""}
          {fmt.date(task.createdAt)}
        </SheetDescription>
      </SheetHeader>

      <form id="task-edit" onSubmit={onSubmit} noValidate className="grid gap-4 p-4">
        <FormField id="title" label="Başlık" defaultValue={task.title} error={errors.title} disabled={pending} />
        <div className="grid gap-1.5">
          <Label htmlFor="description">Açıklama</Label>
          <Textarea id="description" name="description" rows={4} defaultValue={task.description ?? ""} disabled={pending} />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="grid gap-1.5">
            <Label htmlFor="edit-status">Durum</Label>
            <EnumSelect id="edit-status" value={status} onChange={setStatus} labels={TASK_STATUS_LABELS} disabled={pending} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="edit-priority">Öncelik</Label>
            <EnumSelect id="edit-priority" value={priority} onChange={setPriority} labels={PRIORITY_LABELS} disabled={pending} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="edit-assignee">Sorumlu</Label>
            <OptionSelect id="edit-assignee" value={assigneeId} onChange={setAssigneeId} options={assigneeOptions} noneLabel="Atanmamış" disabled={pending} />
          </div>
          <FormField id="dueDate" label="Teslim tarihi" type="date" defaultValue={toDateInput(task.dueDate)} error={errors.dueDate} disabled={pending} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="edit-project">Proje</Label>
          <OptionSelect id="edit-project" value={projectId} onChange={setProjectId} options={projectOptions} noneLabel="Projesiz" disabled={pending} />
        </div>

        {(task.meeting || task.workLog || task.completedAt) && (
          <div className="grid gap-1.5 rounded-lg bg-muted/60 p-3 text-sm">
            {task.meeting && (
              <Link href={`/toplantilar/${task.meeting.id}`} className="inline-flex items-center gap-2 hover:underline">
                <CalendarDays className="size-4 text-muted-foreground" />
                Toplantıdan: {task.meeting.title}
              </Link>
            )}
            {task.workLog && (
              <span className="inline-flex items-center gap-2">
                <ClipboardList className="size-4 text-muted-foreground" />
                İş kaydından: {task.workLog.title}
              </span>
            )}
            {task.completedAt && <span className="text-muted-foreground">Tamamlandı: {fmt.dateTime(task.completedAt)}</span>}
          </div>
        )}
      </form>

      <Separator />
      <section className="p-4" aria-labelledby="activity-title">
        <h3 id="activity-title" className="mb-3 flex items-center gap-2 text-sm font-semibold">
          <History className="size-4" />
          Geçmiş
        </h3>
        {activity === null ? (
          <Loader2 className="size-4 animate-spin text-muted-foreground" />
        ) : activity.length === 0 ? (
          <p className="text-sm text-muted-foreground">Kayıt yok.</p>
        ) : (
          <ol className="grid gap-2.5 border-l pl-4">
            {activity.map((a) => (
              <li key={a.id} className="relative text-sm">
                <span className="absolute top-1.5 -left-[21px] size-2 rounded-full bg-border" aria-hidden />
                <span className="font-medium">{a.actor?.name ?? "Sistem"}</span> {describeActivity(a)}
                <span className="block text-xs text-muted-foreground">{relativeTime(a.createdAt)}</span>
              </li>
            ))}
          </ol>
        )}
      </section>

      <SheetFooter className="mt-auto flex-row justify-between border-t">
        <ConfirmDelete
          trigger={
            <Button type="button" variant="ghost" className="text-destructive hover:text-destructive">
              <Trash2 />
              Sil
            </Button>
          }
          title="Görevi sil"
          description={`"${task.title}" görevi silinecek. Bu işlem görev listelerinden kaldırır.`}
          onConfirm={remove}
        />
        <Button type="submit" form="task-edit" disabled={pending}>
          {pending && <Loader2 className="animate-spin" />}
          Kaydet
        </Button>
      </SheetFooter>
    </>
  );
}
