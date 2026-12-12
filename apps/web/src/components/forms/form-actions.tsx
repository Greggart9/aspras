import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface FormActionsProps extends ComponentProps<"div"> {
  submitLabel: string;
  cancelLabel?: string;
  onCancel?: () => void;
  isLoading?: boolean;
  disabled?: boolean;
}

export function FormActions({ className, submitLabel, cancelLabel = "Cancel", onCancel, isLoading, disabled, children, ...props }: FormActionsProps) {
  return (
    <div className={cn("flex flex-wrap items-center justify-end gap-2", className)} {...props}>
      {children}
      {onCancel && <Button variant="outline" onClick={onCancel} disabled={isLoading}>{cancelLabel}</Button>}
      <Button type="submit" isLoading={isLoading} disabled={disabled}>{submitLabel}</Button>
    </div>
  );
}
