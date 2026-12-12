import { LoadingState } from "@/components/shared/loading-state";
import { Skeleton } from "@/components/ui/skeleton";

export function RouteLoading() {
  return (
    <LoadingState label="Loading page…" className="max-w-reading p-0">
      <Skeleton className="h-8 w-56 max-w-full" />
      <Skeleton className="h-5 w-80 max-w-full" />
      <Skeleton className="h-24" />
    </LoadingState>
  );
}
