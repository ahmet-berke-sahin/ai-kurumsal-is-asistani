export type SourceType = "WorkLog" | "Task" | "Meeting" | "Note" | "Project";
export type ChatSource = { ref: string; type: SourceType; id: string; title: string; date: string | null; href: string };
export type ChatMessage = {
  id: string;
  role: "USER" | "ASSISTANT" | "SYSTEM";
  content: string;
  sources: ChatSource[] | null;
  createdAt: string | Date;
};
export type ConversationItem = { id: string; title: string; updatedAt: string | Date };
