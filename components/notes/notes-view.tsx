"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Building2, Loader2, Lock, MoreHorizontal, NotebookPen, Pencil, Pin, PinOff, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/feedback/empty-state";
import { UserAvatar } from "@/components/layout/user-avatar";
import { NoteDialog, type NoteValues } from "@/components/notes/note-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ConfirmDelete } from "@/components/work/confirm-delete";
import { api } from "@/lib/api/client";
import { fmt } from "@/lib/format";

type Note = NoteValues & { updatedAt: Date | string; author: { id: string; name: string; image: string | null } };

export function NotesView({ notes, currentUserId, projects }: { notes: Note[]; currentUserId: string; projects: { id: string; name: string }[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [isPending, startTransition] = useTransition();
  const [query, setQuery] = useState(params.get("ara") ?? "");
  const scope = params.get("kapsam") ?? "all";

  function setParam(key: string, value: string | null) {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    startTransition(() => router.replace(`${pathname}?${next.toString()}`, { scroll: false }));
  }

  useEffect(() => {
    if ((params.get("ara") ?? "") === query) return;
    const t = setTimeout(() => setParam("ara", query.trim() || null), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  const createButton = <NoteDialog projects={projects} trigger={<Button><Plus />Yeni not</Button>} />;
  // Sabitleme kişiseldir: yalnızca kendi sabitlediğim notlar öne çıkar.
  const sorted = [...notes].sort((a, b) => Number(b.pinned && b.author.id === currentUserId) - Number(a.pinned && a.author.id === currentUserId));

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <Tabs value={scope} onValueChange={(v) => setParam("kapsam", v === "all" ? null : v)}>
          <TabsList>
            <TabsTrigger value="all">Tümü</TabsTrigger>
            <TabsTrigger value="mine">Notlarım</TabsTrigger>
            <TabsTrigger value="company">Şirket notları</TabsTrigger>
          </TabsList>
        </Tabs>
        <div className="relative w-full sm:w-60">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Notlarda ara…" className="pl-8" aria-label="Notlarda ara" />
        </div>
        {isPending && <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Yükleniyor" />}
        <div className="ml-auto">{createButton}</div>
      </div>

      {notes.length === 0 ? (
        <EmptyState
          icon={NotebookPen}
          title={params.get("ara") ? "Aramaya uyan not yok" : scope === "company" ? "Henüz şirket notu yok" : "Henüz notunuz yok"}
          description="Özel notlarınızı yalnızca siz görürsünüz; şirketle paylaşmak istediklerinizi “Şirket” görünürlüğüyle oluşturun."
          action={!params.get("ara") && createButton}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {sorted.map((n) => (
            <NoteCard key={n.id} note={n} mine={n.author.id === currentUserId} projects={projects} onChanged={() => router.refresh()} />
          ))}
        </div>
      )}
    </div>
  );
}

function NoteCard({ note, mine, projects, onChanged }: { note: Note; mine: boolean; projects: { id: string; name: string }[]; onChanged: () => void }) {
  async function togglePin() {
    try {
      await api(`/api/notes/${note.id}`, { method: "PATCH", body: { pinned: !note.pinned } });
      onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "İşlem başarısız.");
    }
  }

  async function remove() {
    try {
      await api(`/api/notes/${note.id}`, { method: "DELETE" });
      toast.success("Not silindi.");
      onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Not silinemedi.");
      throw err;
    }
  }

  return (
    <Card className="gap-0 py-0 transition-shadow hover:shadow-md">
      <div className="flex items-start gap-2 p-4 pb-2">
        <div className="min-w-0 flex-1">
          <h3 className="flex items-center gap-1.5 font-semibold">
            {note.pinned && mine && <Pin className="size-3.5 shrink-0 fill-current text-brand" aria-label="Sabitlenmiş" />}
            <span className="truncate">{note.title}</span>
          </h3>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {note.visibility === "PRIVATE" ? (
              <Badge variant="secondary" className="gap-1 font-normal"><Lock className="size-3" />Özel</Badge>
            ) : (
              <Badge variant="secondary" className="gap-1 bg-accent font-normal text-accent-foreground"><Building2 className="size-3" />Şirket</Badge>
            )}
            {note.project && <Badge variant="outline" className="font-normal">{note.project.name}</Badge>}
          </div>
        </div>
        {mine && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="size-8 text-muted-foreground" aria-label="Not işlemleri"><MoreHorizontal /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <NoteDialog note={note} projects={projects} trigger={<DropdownMenuItem onSelect={(e) => e.preventDefault()}><Pencil />Düzenle</DropdownMenuItem>} />
              <DropdownMenuItem onSelect={togglePin}>{note.pinned ? <><PinOff />Sabitlemeyi kaldır</> : <><Pin />Üste sabitle</>}</DropdownMenuItem>
              <ConfirmDelete
                trigger={<DropdownMenuItem variant="destructive" onSelect={(e) => e.preventDefault()}><Trash2 />Sil</DropdownMenuItem>}
                title="Notu sil"
                description={`"${note.title}" notu silinecek.`}
                onConfirm={remove}
              />
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      <Dialog>
        <DialogTrigger asChild>
          <button type="button" className="px-4 text-left outline-none focus-visible:underline">
            <p className="line-clamp-5 text-sm whitespace-pre-line text-muted-foreground">{note.content}</p>
          </button>
        </DialogTrigger>
        <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{note.title}</DialogTitle>
            <DialogDescription>{note.author.name} · {fmt.dateTime(note.updatedAt)}</DialogDescription>
          </DialogHeader>
          <p className="text-sm whitespace-pre-line">{note.content}</p>
        </DialogContent>
      </Dialog>
      <div className="mt-auto flex items-center gap-2 px-4 pt-3 pb-4 text-xs text-muted-foreground">
        <UserAvatar user={note.author} className="size-5 text-[8px]" />
        <span className="truncate">{mine ? "Siz" : note.author.name}</span>
        <span className="ml-auto shrink-0">{fmt.dateShort(note.updatedAt)}</span>
      </div>
    </Card>
  );
}
