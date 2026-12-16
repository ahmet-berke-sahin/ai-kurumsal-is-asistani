"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Loader2, MoreHorizontal, Pencil } from "lucide-react";
import { toast } from "sonner";
import { FormField, fieldErrors } from "@/components/forms/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { api } from "@/lib/api/client";
import { ROLE_LABELS, ROLES, type Role } from "@/lib/permissions/roles";
import { updateMemberSchema } from "@/lib/validations/company";

type Patch = { role?: Role; status?: "ACTIVE" | "DISABLED"; jobTitle?: string | null };

/**
 * Üye satırındaki yönetim menüsü (yalnızca ADMIN'e gösterilir; sunucu ayrıca denetler).
 * Kendi satırında yalnızca unvan düzenlenebilir: kişi kendi rolünü/durumunu değiştiremez.
 */
export function MemberActions({
  memberId,
  name,
  role,
  status,
  jobTitle,
  self,
}: {
  memberId: string;
  name: string;
  role: Role;
  status: "ACTIVE" | "DISABLED";
  jobTitle: string | null;
  self: boolean;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [titleError, setTitleError] = useState<string>();

  async function update(body: Patch, success: string) {
    setPending(true);
    try {
      await api(`/api/companies/current/members/${memberId}`, { method: "PATCH", body });
      toast.success(success);
      router.refresh();
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "İşlem başarısız.");
      return false;
    } finally {
      setPending(false);
    }
  }

  async function onSaveTitle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = updateMemberSchema.safeParse({ jobTitle: new FormData(event.currentTarget).get("member-job-title") });
    if (!parsed.success) return setTitleError(fieldErrors(parsed.error.issues).jobTitle);
    setTitleError(undefined);
    // Boş bırakılırsa unvan kaldırılır (null).
    if (await update({ jobTitle: parsed.data.jobTitle ?? null }, "Unvan güncellendi.")) setEditOpen(false);
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" className="size-8" aria-label={`${name} için işlemler`} disabled={pending}>
            {pending ? <Loader2 className="animate-spin" /> : <MoreHorizontal />}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuItem onSelect={() => setEditOpen(true)}>
            <Pencil />
            Unvanı düzenle
          </DropdownMenuItem>
          {!self && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuLabel className="text-xs text-muted-foreground">Rolü değiştir</DropdownMenuLabel>
              {ROLES.filter((r) => r !== role).map((r) => (
                <DropdownMenuItem key={r} onSelect={() => update({ role: r }, "Rol güncellendi.")}>
                  {ROLE_LABELS[r]}
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              {status === "ACTIVE" ? (
                <DropdownMenuItem variant="destructive" onSelect={() => update({ status: "DISABLED" }, "Üye devre dışı bırakıldı.")}>
                  Devre dışı bırak
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem onSelect={() => update({ status: "ACTIVE" }, "Üye yeniden etkinleştirildi.")}>Yeniden etkinleştir</DropdownMenuItem>
              )}
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={editOpen} onOpenChange={(o) => { setEditOpen(o); if (o) setTitleError(undefined); }}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Unvanı düzenle</DialogTitle>
            <DialogDescription>{name} için bu şirkette görünecek unvan. Boş bırakılırsa kaldırılır.</DialogDescription>
          </DialogHeader>
          <form id={`job-title-${memberId}`} onSubmit={onSaveTitle} noValidate>
            <FormField id="member-job-title" label="Unvan" defaultValue={jobTitle ?? ""} placeholder="ör. Kıdemli Tasarımcı" maxLength={80} error={titleError} disabled={pending} autoFocus />
          </form>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setEditOpen(false)} disabled={pending}>Vazgeç</Button>
            <Button type="submit" form={`job-title-${memberId}`} disabled={pending}>
              {pending && <Loader2 className="animate-spin" />}
              Kaydet
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
