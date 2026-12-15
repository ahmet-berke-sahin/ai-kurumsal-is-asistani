"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api/client";

export function RevokeInvitationButton({ invitationId }: { invitationId: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function revoke() {
    setPending(true);
    try {
      await api(`/api/companies/current/invitations/${invitationId}`, { method: "DELETE" });
      toast.success("Davet iptal edildi.");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Davet iptal edilemedi.");
      setPending(false);
    }
  }

  return (
    <Button variant="ghost" size="sm" onClick={revoke} disabled={pending}>
      {pending ? <Loader2 className="animate-spin" /> : <X />}
      İptal et
    </Button>
  );
}
