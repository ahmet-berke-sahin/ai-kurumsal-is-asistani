import type { TaskDTO } from "@/services/task.service";

export type Task = TaskDTO;
export type Option = { id: string; name: string };
export type Member = { id: string; name: string; image: string | null; jobTitle?: string | null };

/** Görev bileşenlerinin ihtiyaç duyduğu ortak bağlam (sunucudan gelir). */
export type TaskContext = {
  currentUserId: string;
  canAssign: boolean;
  members: Member[];
  projects: Option[];
};
