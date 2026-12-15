"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { FormField, fieldErrors } from "@/components/forms/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { MemberPicker, type PickerMember } from "@/components/work/member-picker";
import { OptionSelect } from "@/components/work/option-select";
import { api } from "@/lib/api/client";
import { toDateTimeInput } from "@/lib/utils/dates";
import { meetingSchema } from "@/lib/validations/work";

export type MeetingFormValues = {
  id: string;
  title: string;
  description: string | null;
  startsAt: Date | string;
  endsAt: Date | string | null;
  location: string | null;
  project: { id: string; name: string } | null;
  organizer: { id: string } | null;
  participants: { id: string }[];
};

/** Toplantı oluşturma / düzenleme. Düzenleyen kişi her zaman katılımcıdır. */
export function MeetingFormDialog({
  trigger,
  meeting,
  members,
  projects,
  currentUserId,
  defaultProjectId,
}: {
  trigger: ReactNode;
  meeting?: MeetingFormValues;
  members: PickerMember[];
  projects: { id: string; name: string }[];
  currentUserId: string;
  defaultProjectId?: string;
}) {
  const router = useRouter();
  const organizerId = meeting?.organizer?.id ?? currentUserId;
  const [open, setOpen] = useState(false);
  const [projectId, setProjectId] = useState<string | null>(meeting?.project?.id ?? defaultProjectId ?? null);
  const [participants, setParticipants] = useState<string[]>(meeting ? meeting.participants.map((p) => p.id) : [currentUserId]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const editing = Boolean(meeting);
  const projectOptions = meeting?.project && !projects.some((p) => p.id === meeting.project!.id) ? [meeting.project, ...projects] : projects;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const parsed = meetingSchema.safeParse({
      title: data.get("title"),
      description: data.get("description"),
      startsAt: data.get("startsAt"),
      endsAt: data.get("endsAt"),
      location: data.get("location"),
      projectId,
      participantIds: participants,
    });
    if (!parsed.success) return setErrors(fieldErrors(parsed.error.issues));
    setErrors({});
    setPending(true);
    try {
      if (editing) {
        await api(`/api/meetings/${meeting!.id}`, { method: "PATCH", body: parsed.data });
        toast.success("Toplantı güncellendi.");
      } else {
        const created = await api<{ id: string }>("/api/meetings", { body: parsed.data });
        toast.success("Toplantı oluşturuldu.");
        router.push(`/toplantilar/${created.id}`);
      }
      setOpen(false);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Toplantı kaydedilemedi.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) setErrors({}); }}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{editing ? "Toplantıyı düzenle" : "Yeni toplantı"}</DialogTitle>
          <DialogDescription>Saatler İstanbul saatine göre girilir.</DialogDescription>
        </DialogHeader>
        <form id="meeting-form" onSubmit={onSubmit} noValidate className="grid gap-4">
          <FormField id="title" label="Başlık" defaultValue={meeting?.title} error={errors.title} disabled={pending} autoFocus />
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="startsAt" label="Başlangıç" type="datetime-local" defaultValue={toDateTimeInput(meeting?.startsAt)} error={errors.startsAt} disabled={pending} />
            <FormField id="endsAt" label="Bitiş" type="datetime-local" defaultValue={toDateTimeInput(meeting?.endsAt)} error={errors.endsAt} disabled={pending} />
          </div>
          <FormField id="location" label="Konum" defaultValue={meeting?.location ?? ""} placeholder="ör. Toplantı Odası 2 veya Online" error={errors.location} disabled={pending} />
          <div className="grid gap-1.5">
            <Label htmlFor="m-participants">Katılımcılar</Label>
            <MemberPicker id="m-participants" members={members} value={participants} onChange={setParticipants} locked={[organizerId]} disabled={pending} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="m-project">Proje</Label>
            <OptionSelect id="m-project" value={projectId} onChange={setProjectId} options={projectOptions} noneLabel="Projesiz" disabled={pending} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="description">Gündem / açıklama</Label>
            <Textarea id="description" name="description" rows={3} defaultValue={meeting?.description ?? ""} disabled={pending} />
          </div>
        </form>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={pending}>Vazgeç</Button>
          <Button type="submit" form="meeting-form" disabled={pending}>
            {pending && <Loader2 className="animate-spin" />}
            {editing ? "Kaydet" : "Oluştur"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
