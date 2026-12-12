import type { ReactNode } from "react";
import { CircleAlert } from "lucide-react";
import { EmptyState, type EmptyStateProps } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";

export interface ErrorStateProps extends Omit<EmptyStateProps, "icon" | "primaryAction" | "secondaryAction"> {
  onRetry?: () => void;
  retryLabel?: string;
  isRetrying?: boolean;
  alternativeAction?: ReactNode;
}

export function ErrorState({ onRetry, retryLabel = "Try again", isRetrying, alternativeAction, ...props }: ErrorStateProps) {
  return (
    <EmptyState
      {...props}
      icon={<CircleAlert aria-hidden="true" className="size-5 text-destructive" />}
      primaryAction={onRetry && <Button onClick={onRetry} isLoading={isRetrying}>{retryLabel}</Button>}
      secondaryAction={alternativeAction}
    />
  );
}
