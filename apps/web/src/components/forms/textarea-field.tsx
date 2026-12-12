import type { ComponentProps } from "react";
import { FormField, type FieldDetails } from "@/components/forms/form-field";
import { Textarea } from "@/components/ui/textarea";

export type TextareaFieldProps = ComponentProps<typeof Textarea> & FieldDetails & { fieldClassName?: string };

export function TextareaField({
  label, description, error, fieldClassName, id, required, disabled,
  "aria-describedby": describedBy, "aria-invalid": invalid, ...props
}: TextareaFieldProps) {
  return (
    <FormField
      {...{ label, description, error, id, required, disabled, describedBy, invalid }}
      className={fieldClassName}
    >
      {(control) => <Textarea {...props} {...control} required={required} disabled={disabled} />}
    </FormField>
  );
}
