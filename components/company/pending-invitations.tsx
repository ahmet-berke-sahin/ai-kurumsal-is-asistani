"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Building2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api/client";
import { ROLE_LABELS, type Role } from "@/lib/permissions/roles";

export type PendingInvitation = {
  id: string;
  companyName: string;
  role: Role;
  invitedBy: string | null;
};

/** Kullanıcının e-postasına gelmiş bekleyen davetler — tek tıkla katılım. */
export function PendingInvitations({ invitations }: { invitations: PendingInvitation[] }) {
  const router = useRouter();
  const [acceptingId, setAcceptingId] = useState<string | null>(null);

  async function accept(id: string) {
    setAcceptingId(id);
    try {
      const result = await api<{ companyName: string }>(`/api/invitations/${id}/accept`, { method: "POST" });
      toast.success(`${result.companyName} şirketine katıldınız.`);
      router.replace("/genel-bakis");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Davet kabul edilemedi.");
      setAcceptingId(null);
    }
  }

  return (
    <ul className="divide-y rounded-lg border">
      {invitations.map((inv) => (
        <li key={inv.id} className="flex items-center gap-3 p-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-md bg-accent text-accent-foreground">
            <Building2 className="size-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{inv.companyName}</p>
            <p className="truncate text-xs text-muted-foreground">
              {inv.invitedBy ? `${inv.invitedBy} davet etti · ` : ""}
              <Badge variant="secondary" className="ml-0.5 px-1.5 py-0 text-[10px]">
                {ROLE_LABELS[inv.role]}
              </Badge>
            </p>
          </div>
          <Button size="sm" onClick={() => accept(inv.id)} disabled={acceptingId !== null}>
            {acceptingId === inv.id && <Loader2 className="animate-spin" />}
            Katıl
          </Button>
        </li>
      ))}
    </ul>
  );
}
