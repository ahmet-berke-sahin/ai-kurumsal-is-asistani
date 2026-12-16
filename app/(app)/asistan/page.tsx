import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AssistantView } from "@/components/assistant/assistant-view";
import type { ChatMessage } from "@/components/assistant/types";
import { PageHeader } from "@/components/layout/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { AppError } from "@/lib/errors";
import { can } from "@/lib/permissions/roles";
import { requirePageContext } from "@/lib/tenant/page";
import { aiAccess } from "@/services/ai/access";
import { getConversation, listConversations } from "@/services/ai/work-assistant";

export const metadata: Metadata = { title: "AI Asistanı" };

export default function AssistantPage({ searchParams }: PageProps<"/asistan">) {
  return (
    <>
      <PageHeader title="AI Asistanı" description="İş geçmişinizle ilgili sorular sorun; cevaplar kayıtlarınıza dayanır." />
      <Suspense fallback={<Skeleton className="h-[32rem] rounded-xl" />}>
        <Assistant searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Assistant({ searchParams }: { searchParams: PageProps<"/asistan">["searchParams"] }) {
  const ctx = await requirePageContext();
  const { sohbet } = await searchParams;
  const id = typeof sohbet === "string" && sohbet ? sohbet : null;
  const ai = await aiAccess(ctx);
  // Yetkisi olmayan rol için konuşma listesi de getirilmez.
  const [conversations, conversation] = await Promise.all([
    can(ctx.role, "ai:use") ? listConversations(ctx) : [],
    id
      ? getConversation(ctx, id).catch((err) => {
          if (err instanceof AppError && err.code === "NOT_FOUND") notFound();
          throw err;
        })
      : null,
  ]);
  return (
    <AssistantView
      key={id ?? "new"}
      conversations={conversations}
      conversationId={id}
      initialMessages={(conversation?.messages ?? []) as unknown as ChatMessage[]}
      ai={ai}
    />
  );
}
