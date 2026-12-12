import { useId, type AriaAttributes, type ReactNode } from "react";
import { FormError } from "@/components/forms/form-error";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export interface FieldDetails {
  label: ReactNode;
  description?: ReactNode;
  error?: string;
}

type FieldControlProps = Pick<AriaAttributes, "aria-describedby" | "aria-invalid"> & { id: string };

export interface FormFieldProps extends FieldDetails {
  id?: string;
  required?: boolean;
  disabled?: boolean;
  describedBy?: string;
  invalid?: AriaAttributes["aria-invalid"];
  className?: string;
  children: (control: FieldControlProps) => ReactNode;
}

export function FormField({
  label, description, error, id: suppliedId, required, disabled, describedBy, invalid, className, children
}: FormFieldProps) {
  const generatedId = useId();
  const id = suppliedId ?? generatedId;
  const descriptionId = description != null ? id + "-description" : undefined;
  const errorId = error ? id + "-error" : undefined;
  const descriptions = [describedBy, descriptionId, errorId].filter(Boolean).join(" ");

  return (
    <div className={cn("grid min-w-0 gap-field-gap", className)}>
      <Label htmlFor={id} className={disabled ? "cursor-not-allowed text-disabled-foreground" : undefined}>
        {label}
        {required && <span aria-hidden="true" className="ml-1 text-destructive">*</span>}
      </Label>
      {children({ id, "aria-describedby": descriptions || undefined, "aria-invalid": error ? true : invalid })}
      {descriptionId && <div id={descriptionId} className="text-body-sm text-muted-foreground">{description}</div>}
      {errorId && <FormError id={errorId}>{error}</FormError>}
    </div>
  );
}
