"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Bot, CalendarDays, ClipboardList, FolderKanban, ListChecks, Loader2, MessageSquarePlus, NotebookPen, Send, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { DemoBadge } from "@/components/ai/demo-badge";
import type { AIAccess } from "@/components/ai/types";
import { relativeTime } from "@/components/notifications/notification-meta";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmDelete } from "@/components/work/confirm-delete";
import { api } from "@/lib/api/client";
import { fmt } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Markdown } from "./markdown";
import type { ChatMessage, ChatSource, ConversationItem, SourceType } from "./types";

const EXAMPLES = [
  "Bu hafta tamamladığım işleri özetle.",
  "Yarın hangi işleri yapmam gerekiyor?",
  "Son toplantımızda hangi kararlar alındı?",
  "Son 30 günde hangi projelerde çalıştım?",
  "Geçen haftaki çalışmalarımı yöneticime sunabileceğim şekilde raporla.",
];

const SOURCE_ICON: Record<SourceType, typeof Bot> = {
  WorkLog: ClipboardList,
  Task: ListChecks,
  Meeting: CalendarDays,
  Note: NotebookPen,
  Project: FolderKanban,
};
const SOURCE_LABEL: Record<SourceType, string> = { WorkLog: "İş kaydı", Task: "Görev", Meeting: "Toplantı", Note: "Not", Project: "Proje" };

type ChatResponse = { conversationId: string; messages: ChatMessage[]; demo: boolean };

export function AssistantView({
  conversations,
  conversationId,
  initialMessages,
  ai,
}: {
  conversations: ConversationItem[];
  conversationId: string | null;
  initialMessages: ChatMessage[];
  ai: AIAccess;
}) {
  const router = useRouter();
  const [messages, setMessages] = useState(initialMessages);
  const [prev, setPrev] = useState(initialMessages);
  if (prev !== initialMessages) {
    setPrev(initialMessages);
    setMessages(initialMessages);
  }
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const tmpId = useRef(0);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, sending]);

  async function send(text: string) {
    const message = text.trim();
    if (message.length < 2 || sending) return;
    tmpId.current += 1;
    const optimistic: ChatMessage = { id: `tmp-${tmpId.current}`, role: "USER", content: message, sources: null, createdAt: "" };
    setMessages((m) => [...m, optimistic]);
    setInput("");
    setSending(true);
    try {
      const res = await api<ChatResponse>("/api/ai/chat", { body: { conversationId: conversationId ?? undefined, message } });
      setMessages((m) => [...m.filter((x) => x.id !== optimistic.id), ...res.messages]);
      if (res.conversationId !== conversationId) router.replace(`/asistan?sohbet=${res.conversationId}`, { scroll: false });
      router.refresh();
    } catch (err) {
      // Mesaj kaydedilmedi: metni geri koy, kullanıcı tekrar deneyebilsin.
      setMessages((m) => m.filter((x) => x.id !== optimistic.id));
      setInput(message);
      toast.error(err instanceof Error ? err.message : "Asistan yanıt veremedi.");
    } finally {
      setSending(false);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    send(input);
  }

  async function remove(id: string) {
    try {
      await api(`/api/ai/conversations/${id}`, { method: "DELETE" });
      toast.success("Sohbet silindi.");
      if (id === conversationId) router.replace("/asistan");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Sohbet silinemedi.");
      throw err;
    }
  }

  return (
    <div className="grid min-h-[calc(100dvh-9rem)] grid-cols-1 gap-4 lg:grid-cols-[16rem_minmax(0,1fr)]">
      <aside aria-label="Sohbetler" className="grid content-start gap-2">
        <Button asChild variant="outline" className="justify-start">
          <Link href="/asistan"><MessageSquarePlus />Yeni sohbet</Link>
        </Button>
        {conversations.length > 0 && (
          <>
            <p className="mt-2 px-1 text-xs font-medium text-muted-foreground">Geçmiş sohbetler</p>
            <ul className="grid max-h-40 gap-0.5 overflow-x-hidden overflow-y-auto lg:max-h-[calc(100dvh-14rem)]">
              {conversations.map((c) => (
                <li key={c.id} className="group flex items-center">
                  <Link
                    href={`/asistan?sohbet=${c.id}`}
                    aria-current={c.id === conversationId ? "page" : undefined}
                    className={cn(
                      "min-w-0 flex-1 rounded-md px-2 py-1.5 text-sm hover:bg-muted",
                      c.id === conversationId && "bg-muted font-medium",
                    )}
                  >
                    <span className="block truncate">{c.title}</span>
                    <span className="block text-xs font-normal text-muted-foreground">{relativeTime(c.updatedAt)}</span>
                  </Link>
                  <ConfirmDelete
                    trigger={
                      <Button variant="ghost" size="icon" className="size-7 shrink-0 text-muted-foreground opacity-100 lg:opacity-0 lg:group-hover:opacity-100 lg:focus-visible:opacity-100" aria-label={`"${c.title}" sohbetini sil`}>
                        <Trash2 className="size-3.5" />
                      </Button>
                    }
                    title="Sohbeti sil"
                    description="Bu sohbet ve tüm mesajları silinecek."
                    onConfirm={() => remove(c.id)}
                  />
                </li>
              ))}
            </ul>
          </>
        )}
      </aside>

      <Card className="flex min-h-[28rem] flex-col gap-0 py-0">
        <div className="flex-1 overflow-y-auto p-4 sm:p-6" aria-live="polite">
          {!ai.available && (
            <div className="mb-4 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm">{ai.reason}</div>
          )}
          {messages.length === 0 ? (
            <div className="mx-auto grid max-w-xl justify-items-center gap-4 py-10 text-center">
              <div className="grid size-12 place-items-center rounded-full bg-accent text-brand"><Sparkles className="size-6" /></div>
              <div>
                <h3 className="font-semibold">İş geçmişinize sorun</h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  Asistan yalnızca erişebildiğiniz iş kayıtları, görevler, toplantılar ve notlardan yararlanır; cevaplarda kaynakları gösterir.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2">
                {EXAMPLES.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => send(q)}
                    disabled={!ai.available || sending}
                    className="rounded-full border px-3 py-1.5 text-xs transition-colors hover:bg-muted disabled:opacity-50"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <ol className="grid gap-5">
              {messages.map((m) => (
                <li key={m.id}>{m.role === "USER" ? <UserBubble message={m} /> : <AssistantBubble message={m} demo={ai.demo} />}</li>
              ))}
              {sending && (
                <li className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" />
                  Kayıtlarınız inceleniyor…
                </li>
              )}
            </ol>
          )}
          <div ref={endRef} />
        </div>
        <form onSubmit={onSubmit} className="flex items-end gap-2 border-t p-3 sm:p-4">
          <Textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                send(input);
              }
            }}
            placeholder={ai.available ? "Bir soru yazın… (Enter gönderir, Shift+Enter yeni satır)" : "Yapay zekâ şu anda kullanılamıyor."}
            rows={2}
            maxLength={2000}
            aria-label="Asistana mesaj"
            disabled={!ai.available || sending}
            className="max-h-40 resize-none"
          />
          <Button type="submit" size="icon" aria-label="Gönder" disabled={!ai.available || sending || input.trim().length < 2}>
            {sending ? <Loader2 className="animate-spin" /> : <Send />}
          </Button>
        </form>
      </Card>
    </div>
  );
}

function UserBubble({ message }: { message: ChatMessage }) {
  return (
    <div className="flex justify-end">
      <p className="max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-4 py-2.5 text-sm whitespace-pre-line text-primary-foreground">{message.content}</p>
    </div>
  );
}

function AssistantBubble({ message, demo }: { message: ChatMessage; demo: boolean }) {
  const sources: ChatSource[] = message.sources ?? [];
  return (
    <div className="flex gap-3">
      <div className="grid size-8 shrink-0 place-items-center rounded-full bg-accent text-brand"><Bot className="size-4" /></div>
      <div className="min-w-0 flex-1">
        {demo && message.content.startsWith("**Demo yanıt**") && <div className="mb-1.5"><DemoBadge /></div>}
        <Markdown text={message.content} sources={sources} />
        {sources.length > 0 && (
          <div className="mt-3">
            <p className="mb-1.5 text-xs font-medium text-muted-foreground">Kaynaklar</p>
            <ol className="flex flex-wrap gap-1.5">
              {sources.map((s, i) => {
                const Icon = SOURCE_ICON[s.type];
                return (
                  <li key={s.ref}>
                    <Link href={s.href} className="inline-flex max-w-72 items-center gap-1.5 rounded-md border bg-background px-2 py-1 text-xs hover:bg-muted">
                      <span className="font-semibold text-brand">{i + 1}</span>
                      <Icon className="size-3.5 shrink-0 text-muted-foreground" aria-label={SOURCE_LABEL[s.type]} />
                      <span className="truncate">{s.title}</span>
                      {s.date && <span className="shrink-0 text-muted-foreground">{fmt.dateOnlyShort(s.date)}</span>}
                    </Link>
                  </li>
                );
              })}
            </ol>
          </div>
        )}
      </div>
    </div>
  );
}
