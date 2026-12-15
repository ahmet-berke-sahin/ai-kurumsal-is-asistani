import { Skeleton } from "@/components/ui/skeleton";

/** Form yüklenirken gösterilen iskelet. */
export function FormSkeleton({ fields = 2 }: { fields?: number }) {
  return (
    <div className="grid gap-4" aria-busy="true" aria-label="Yükleniyor">
      {Array.from({ length: fields }).map((_, i) => (
        <div key={i} className="grid gap-2">
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-9 w-full" />
        </div>
      ))}
      <Skeleton className="mt-2 h-9 w-full" />
    </div>
  );
}
