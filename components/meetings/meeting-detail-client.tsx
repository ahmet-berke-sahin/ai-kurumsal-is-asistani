"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { CheckCircle2, ListChecks, Loader2, Pencil, Plus, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/feedback/empty-state";
import { UserAvatar } from "@/components/layout/user-avatar";
import { relativeTime } from "@/components/notifications/notification-meta";
import { TaskFormDialog } from "@/components/tasks/task-form-dialog";
import { TaskSheet } from "@/components/tasks/task-sheet";
import { TaskTable } from "@/components/tasks/task-table";
import type { Task, TaskContext } from "@/components/tasks/types";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmDelete } from "@/components/work/confirm-delete";
import { ItemsInput } from "@/components/work/items-input";
import { api } from "@/lib/api/client";

/** Kararlar: düzenleyen kişi satır satır düzenler; diğer katılımcılar okur. */
export function MeetingDecisions({ meetingId, decisions, canManage }: { meetingId: string; decisions: string[]; canManage: boolean }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [items, setItems] = useState(decisions);
  const [pending, setPending] = useState(false);

  async function save() {
    setPending(true);
    try {
      await api(`/api/meetings/${meetingId}`, { method: "PATCH", body: { decisions: items } });
      toast.success("Kararlar kaydedildi.");
      setEditing(false);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Kararlar kaydedilemedi.");
    } finally {
      setPending(false);
    }
  }

  if (editing) {
    return (
      <div className="grid gap-3">
        <ItemsInput id="decisions" items={items} onChange={setItems} placeholder="ör. Ödeme akışı sadeleştirilecek" addLabel="Karar ekle" disabled={pending} />
        <div className="flex gap-2">
          <Button size="sm" onClick={save} disabled={pending}>{pending && <Loader2 className="animate-spin" />}Kaydet</Button>
          <Button size="sm" variant="ghost" onClick={() => { setItems(decisions); setEditing(false); }} disabled={pending}>Vazgeç</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-3">
      {decisions.length === 0 ? (
        <p className="text-sm text-muted-foreground">Henüz karar eklenmedi.</p>
      ) : (
        <ul className="grid gap-2">
          {decisions.map((d, i) => (
            <li key={i} className="flex gap-2 text-sm">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" />
              {d}
            </li>
          ))}
        </ul>
      )}
      {canManage && (
        <Button size="sm" variant="outline" className="justify-self-start" onClick={() => { setItems(decisions.length ? decisions : [""]); setEditing(true); }}>
          <Pencil />
          Kararları düzenle
        </Button>
      )}
    </div>
  );
}

type Note = { id: string; content: string; createdAt: Date | string; author: { id: string; name: string; image: string | null } | null };

/** Toplantı notları: tüm katılımcılar ekleyebilir, herkes yalnızca kendi notunu silebilir. */
export function MeetingNotes({ meetingId, notes, currentUserId, isAdmin }: { meetingId: string; notes: Note[]; currentUserId: string; isAdmin: boolean }) {
  const router = useRouter();
  const [content, setContent] = useState("");
  const [pending, setPending] = useState(false);

  async function add(event: FormEvent) {
    event.preventDefault();
    if (!content.trim()) return;
    setPending(true);
    try {
      await api(`/api/meetings/${meetingId}/notes`, { body: { content } });
      setContent("");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Not eklenemedi.");
    } finally {
      setPending(false);
    }
  }

  async function remove(id: string) {
    try {
      await api(`/api/meetings/${meetingId}/notes/${id}`, { method: "DELETE" });
      toast.success("Not silindi.");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Not silinemedi.");
      throw err;
    }
  }

  return (
    <div className="grid gap-4">
      {notes.length === 0 ? (
        <p className="text-sm text-muted-foreground">Henüz not yok. Toplantı sırasında veya sonrasında not ekleyin.</p>
      ) : (
        <ul className="grid gap-3">
          {notes.map((n) => (
            <li key={n.id} className="flex gap-3">
              <UserAvatar user={n.author ?? { name: "?", image: null }} className="size-8 text-xs" />
              <div className="min-w-0 flex-1 rounded-lg bg-muted/60 px-3 py-2">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium">{n.author?.name ?? "Silinmiş kullanıcı"}</span>
                  <span className="text-xs text-muted-foreground">{relativeTime(n.createdAt)}</span>
                  {(n.author?.id === currentUserId || isAdmin) && (
                    <ConfirmDelete
                      trigger={<Button variant="ghost" size="icon" className="ml-auto size-6 text-muted-foreground" aria-label="Notu sil"><Trash2 className="size-3.5" /></Button>}
                      title="Notu sil"
                      description="Bu toplantı notu kalıcı olarak silinecek."
                      onConfirm={() => remove(n.id)}
                    />
                  )}
                </div>
                <p className="mt-1 text-sm whitespace-pre-line">{n.content}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={add} className="flex items-end gap-2">
        <Textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Not ekleyin…"
          rows={2}
          maxLength={5000}
          aria-label="Toplantı notu"
          disabled={pending}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) add(e);
          }}
        />
        <Button type="submit" size="icon" disabled={pending || !content.trim()} aria-label="Notu gönder">
          {pending ? <Loader2 className="animate-spin" /> : <Send />}
        </Button>
      </form>
    </div>
  );
}

/** Toplantıdan türetilen görevler ve yeni görev oluşturma. */
export function MeetingTasks({ meetingId, tasks: initial, ctx, projectId }: { meetingId: string; tasks: Task[]; ctx: TaskContext; projectId: string | null }) {
  const [tasks, setTasks] = useState(initial);
  const [prev, setPrev] = useState(initial);
  if (prev !== initial) {
    setPrev(initial);
    setTasks(initial);
  }
  const [selected, setSelected] = useState<Task | null>(null);
  const [now] = useState(() => Date.now());
  const router = useRouter();

  async function toggle(task: Task, done: boolean) {
    try {
      const updated = await api<Task>(`/api/tasks/${task.id}`, { method: "PATCH", body: { status: done ? "DONE" : "TODO" } });
      setTasks((ts) => ts.map((t) => (t.id === task.id ? updated : t)));
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Görev güncellenemedi.");
    }
  }

  return (
    <div className="grid gap-3">
      {tasks.length === 0 ? (
        <EmptyState compact icon={ListChecks} title="Bu toplantıdan görev oluşturulmadı" description="Toplantıda alınan aksiyonları göreve dönüştürün." />
      ) : (
        <TaskTable tasks={tasks} now={now} onOpen={setSelected} onToggleDone={toggle} />
      )}
      <TaskFormDialog
        ctx={ctx}
        endpoint={`/api/meetings/${meetingId}/tasks`}
        defaults={{ projectId }}
        trigger={<Button variant="outline" size="sm" className="justify-self-start"><Plus />Toplantıdan görev oluştur</Button>}
      />
      <TaskSheet
        task={selected}
        ctx={ctx}
        onClose={() => setSelected(null)}
        onChanged={(t) => { setTasks((ts) => ts.map((x) => (x.id === t.id ? t : x))); setSelected(t); }}
        onDeleted={(id) => setTasks((ts) => ts.filter((t) => t.id !== id))}
      />
    </div>
  );
}

export function DeleteMeetingButton({ meetingId, title }: { meetingId: string; title: string }) {
  const router = useRouter();
  return (
    <ConfirmDelete
      trigger={<Button variant="ghost" className="text-destructive hover:text-destructive" aria-label="Toplantıyı sil"><Trash2 /></Button>}
      title="Toplantıyı sil"
      description={`"${title}" toplantısı silinecek. Toplantıdan oluşturulan görevler silinmez.`}
      onConfirm={async () => {
        try {
          await api(`/api/meetings/${meetingId}`, { method: "DELETE" });
          toast.success("Toplantı silindi.");
          router.push("/toplantilar");
          router.refresh();
        } catch (err) {
          toast.error(err instanceof Error ? err.message : "Toplantı silinemedi.");
          throw err;
        }
      }}
    />
  );
}
