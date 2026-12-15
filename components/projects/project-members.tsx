"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Loader2, UserMinus, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { UserAvatar } from "@/components/layout/user-avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDelete } from "@/components/work/confirm-delete";
import { MemberPicker, type PickerMember } from "@/components/work/member-picker";
import { api } from "@/lib/api/client";

type ProjectMember = {
  role: "OWNER" | "MEMBER";
  user: { id: string; name: string; email: string; image: string | null; jobTitle: string | null };
};

/** Proje üyeleri listesi; yönetme yetkisi varsa üye ekleme / çıkarma. */
export function ProjectMembers({
  projectId,
  ownerId,
  members,
  companyMembers,
  canManage,
}: {
  projectId: string;
  ownerId: string | null;
  members: ProjectMember[];
  companyMembers: PickerMember[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [toAdd, setToAdd] = useState<string[]>([]);
  const [pending, setPending] = useState(false);
  const memberIds = new Set(members.map((m) => m.user.id));
  const candidates = companyMembers.filter((m) => !memberIds.has(m.id));

  async function add() {
    setPending(true);
    try {
      await api(`/api/projects/${projectId}/members`, { body: { userIds: toAdd } });
      toast.success(toAdd.length === 1 ? "Üye eklendi." : `${toAdd.length} üye eklendi.`);
      setToAdd([]);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Üye eklenemedi.");
    } finally {
      setPending(false);
    }
  }

  async function remove(userId: string) {
    try {
      await api(`/api/projects/${projectId}/members/${userId}`, { method: "DELETE" });
      toast.success("Üye projeden çıkarıldı.");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Üye çıkarılamadı.");
      throw err;
    }
  }

  return (
    <div className="grid gap-4">
      {canManage && candidates.length > 0 && (
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="flex-1">
            <MemberPicker members={candidates} value={toAdd} onChange={setToAdd} placeholder="Projeye eklenecek kişileri seçin" disabled={pending} />
          </div>
          <Button onClick={add} disabled={pending || toAdd.length === 0}>
            {pending ? <Loader2 className="animate-spin" /> : <UserPlus />}
            Ekle
          </Button>
        </div>
      )}
      <ul className="divide-y rounded-xl border bg-card">
        {members.map((m) => (
          <li key={m.user.id} className="flex items-center gap-3 px-4 py-3">
            <UserAvatar user={m.user} className="size-9" />
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                {m.user.name}
                {(m.role === "OWNER" || m.user.id === ownerId) && <Badge variant="secondary">Proje sahibi</Badge>}
              </p>
              <p className="truncate text-xs text-muted-foreground">{m.user.jobTitle ?? m.user.email}</p>
            </div>
            {canManage && m.user.id !== ownerId && (
              <ConfirmDelete
                trigger={
                  <Button variant="ghost" size="sm" className="text-muted-foreground">
                    <UserMinus />
                    <span className="sr-only sm:not-sr-only">Çıkar</span>
                  </Button>
                }
                title="Üyeyi projeden çıkar"
                description={`${m.user.name} projeden çıkarılacak. Kişiye atanmış görevler değişmez.`}
                confirmLabel="Çıkar"
                onConfirm={() => remove(m.user.id)}
              />
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
