"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api/client";

export function AcceptInvitationButton({ token }: { token: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function accept() {
    setPending(true);
    try {
      const result = await api<{ companyName: string }>(`/api/invitations/token/${token}`, { method: "POST" });
      toast.success(`${result.companyName} şirketine katıldınız.`);
      router.replace("/genel-bakis");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Davet kabul edilemedi.");
      setPending(false);
    }
  }

  return (
    <Button className="w-full" onClick={accept} disabled={pending}>
      {pending && <Loader2 className="animate-spin" />}
      Daveti kabul et ve katıl
    </Button>
  );
}
