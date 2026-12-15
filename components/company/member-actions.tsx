"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Loader2, MoreHorizontal } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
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

/** Üye satırındaki yönetim menüsü (rol değiştirme, devre dışı bırakma). Yalnızca ADMIN'e gösterilir. */
export function MemberActions({
  memberId,
  role,
  status,
}: {
  memberId: string;
  role: Role;
  status: "ACTIVE" | "DISABLED";
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function update(body: { role?: Role; status?: "ACTIVE" | "DISABLED" }, success: string) {
    setPending(true);
    try {
      await api(`/api/companies/current/members/${memberId}`, { method: "PATCH", body });
      toast.success(success);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "İşlem başarısız.");
    } finally {
      setPending(false);
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="size-8" aria-label="Üye işlemleri" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" /> : <MoreHorizontal />}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuLabel className="text-xs text-muted-foreground">Rolü değiştir</DropdownMenuLabel>
        {ROLES.filter((r) => r !== role).map((r) => (
          <DropdownMenuItem key={r} onSelect={() => update({ role: r }, "Rol güncellendi.")}>
            {ROLE_LABELS[r]}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        {status === "ACTIVE" ? (
          <DropdownMenuItem
            variant="destructive"
            onSelect={() => update({ status: "DISABLED" }, "Üye devre dışı bırakıldı.")}
          >
            Devre dışı bırak
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem onSelect={() => update({ status: "ACTIVE" }, "Üye yeniden etkinleştirildi.")}>
            Yeniden etkinleştir
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
