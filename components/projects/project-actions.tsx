"use client";

import { useRouter } from "next/navigation";
import { Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ProjectFormDialog, type ProjectFormValues } from "@/components/projects/project-form-dialog";
import { Button } from "@/components/ui/button";
import { ConfirmDelete } from "@/components/work/confirm-delete";
import { api } from "@/lib/api/client";

export function ProjectActions({ project, teams }: { project: ProjectFormValues & { id: string }; teams: { id: string; name: string }[] }) {
  const router = useRouter();
  return (
    <>
      <ProjectFormDialog
        project={project}
        teams={teams}
        trigger={
          <Button variant="outline">
            <Pencil />
            Düzenle
          </Button>
        }
      />
      <ConfirmDelete
        trigger={
          <Button variant="ghost" className="text-destructive hover:text-destructive" aria-label="Projeyi sil">
            <Trash2 />
          </Button>
        }
        title="Projeyi sil"
        description={`"${project.name}" projesi listelerden kaldırılacak. Projeye bağlı görevler ve kayıtlar silinmez.`}
        onConfirm={async () => {
          try {
            await api(`/api/projects/${project.id}`, { method: "DELETE" });
            toast.success("Proje silindi.");
            router.push("/projeler");
            router.refresh();
          } catch (err) {
            toast.error(err instanceof Error ? err.message : "Proje silinemedi.");
            throw err;
          }
        }}
      />
    </>
  );
}
