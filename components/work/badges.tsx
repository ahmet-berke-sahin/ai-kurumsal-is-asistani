import { Badge } from "@/components/ui/badge";
import { PRIORITY, PROJECT_STATUS, TASK_STATUS, type PriorityKey, type TaskStatusKey } from "@/lib/labels";
import { cn } from "@/lib/utils";

export function StatusBadge({ status, className }: { status: TaskStatusKey; className?: string }) {
  return (
    <Badge variant="secondary" className={cn("border-0 font-medium", TASK_STATUS[status].tone, className)}>
      {TASK_STATUS[status].label}
    </Badge>
  );
}

export function PriorityLabel({ priority, className }: { priority: PriorityKey; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-xs text-muted-foreground", className)}>
      <span className={cn("size-2 rounded-full", PRIORITY[priority].dot)} aria-hidden />
      {PRIORITY[priority].label}
    </span>
  );
}

const PROJECT_TONE: Record<keyof typeof PROJECT_STATUS, string> = {
  PLANNING: "bg-muted text-muted-foreground",
  ACTIVE: "bg-success/15 text-[oklch(0.45_0.11_155)]",
  ON_HOLD: "bg-warning/15 text-[oklch(0.5_0.12_70)]",
  COMPLETED: "bg-accent text-accent-foreground",
  CANCELLED: "bg-destructive/10 text-destructive",
};

export function ProjectStatusBadge({ status }: { status: keyof typeof PROJECT_STATUS }) {
  return (
    <Badge variant="secondary" className={cn("border-0 font-medium", PROJECT_TONE[status])}>
      {PROJECT_STATUS[status]}
    </Badge>
  );
}
