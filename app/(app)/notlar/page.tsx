import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { NotesView } from "@/components/notes/notes-view";
import { Skeleton } from "@/components/ui/skeleton";
import { requirePageContext } from "@/lib/tenant/page";
import { listNotes } from "@/services/note.service";
import { projectOptions } from "@/services/project.service";

export const metadata: Metadata = { title: "Notlar" };

export default function NotesPage({ searchParams }: PageProps<"/notlar">) {
  return (
    <>
      <PageHeader title="Notlar" description="Kişisel notlarınız ve şirketle paylaşılan notlar." />
      <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
        <Notes searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Notes({ searchParams }: { searchParams: PageProps<"/notlar">["searchParams"] }) {
  const ctx = await requirePageContext();
  const { kapsam, ara } = await searchParams;
  const scope = kapsam === "mine" || kapsam === "company" ? kapsam : undefined;
  const q = typeof ara === "string" ? ara.slice(0, 100) : undefined;
  const [notes, projects] = await Promise.all([listNotes(ctx, { scope, q }), projectOptions(ctx)]);
  return <NotesView notes={notes} currentUserId={ctx.userId} projects={projects} />;
}
