"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { FormField, fieldErrors } from "@/components/forms/form-field";
import type { Task, TaskContext } from "@/components/tasks/types";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { EnumSelect, OptionSelect } from "@/components/work/option-select";
import { api } from "@/lib/api/client";
import { PRIORITY_LABELS, TASK_STATUS_LABELS, type PriorityKey, type TaskStatusKey } from "@/lib/labels";
import { taskSchema } from "@/lib/validations/work";

/**
 * Görev oluşturma penceresi.
 * `endpoint`: toplantıdan görev oluştururken "/api/meetings/:id/tasks" kullanılır.
 */
export function TaskFormDialog({
  ctx,
  trigger,
  defaults = {},
  endpoint = "/api/tasks",
  lockProject = false,
  onCreated,
}: {
  ctx: TaskContext;
  trigger: ReactNode;
  defaults?: { projectId?: string | null; status?: TaskStatusKey; title?: string; workLogId?: string };
  endpoint?: string;
  lockProject?: boolean;
  onCreated?: (task: Task) => void;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<TaskStatusKey>(defaults.status ?? "TODO");
  const [priority, setPriority] = useState<PriorityKey>("MEDIUM");
  const [projectId, setProjectId] = useState<string | null>(defaults.projectId ?? null);
  const [assigneeId, setAssigneeId] = useState<string | null>(ctx.currentUserId);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);

  const assigneeOptions = ctx.canAssign ? ctx.members : ctx.members.filter((m) => m.id === ctx.currentUserId);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const parsed = taskSchema.safeParse({
      title: data.get("title"),
      description: data.get("description"),
      dueDate: data.get("dueDate"),
      status,
      priority,
      projectId,
      assigneeId,
      workLogId: defaults.workLogId,
    });
    if (!parsed.success) return setErrors(fieldErrors(parsed.error.issues));
    setErrors({});
    setPending(true);
    try {
      const task = await api<Task>(endpoint, { body: parsed.data });
      toast.success("Görev oluşturuldu.");
      onCreated?.(task);
      setOpen(false);
      form.reset();
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Görev oluşturulamadı.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) {
          setErrors({});
          setStatus(defaults.status ?? "TODO");
          setProjectId(defaults.projectId ?? null);
        }
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Yeni görev</DialogTitle>
          <DialogDescription>
            {ctx.canAssign ? "Görevi kendinize veya bir ekip arkadaşınıza atayabilirsiniz." : "Görev size atanır."}
          </DialogDescription>
        </DialogHeader>
        <form id="task-form" onSubmit={onSubmit} noValidate className="grid gap-4">
          <FormField id="title" label="Başlık" defaultValue={defaults.title} error={errors.title} disabled={pending} autoFocus />
          <div className="grid gap-1.5">
            <Label htmlFor="description">Açıklama</Label>
            <Textarea id="description" name="description" rows={3} disabled={pending} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="task-status">Durum</Label>
              <EnumSelect id="task-status" value={status} onChange={setStatus} labels={TASK_STATUS_LABELS} disabled={pending} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="task-priority">Öncelik</Label>
              <EnumSelect id="task-priority" value={priority} onChange={setPriority} labels={PRIORITY_LABELS} disabled={pending} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="task-assignee">Sorumlu</Label>
              <OptionSelect id="task-assignee" value={assigneeId} onChange={setAssigneeId} options={assigneeOptions} noneLabel="Atanmamış" disabled={pending} />
              {errors.assigneeId && <p className="text-xs text-destructive">{errors.assigneeId}</p>}
            </div>
            <FormField id="dueDate" label="Teslim tarihi" type="date" error={errors.dueDate} disabled={pending} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="task-project">Proje</Label>
            <OptionSelect id="task-project" value={projectId} onChange={setProjectId} options={ctx.projects} noneLabel="Projesiz" disabled={pending || lockProject} />
          </div>
        </form>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={pending}>Vazgeç</Button>
          <Button type="submit" form="task-form" disabled={pending}>
            {pending && <Loader2 className="animate-spin" />}
            Oluştur
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
