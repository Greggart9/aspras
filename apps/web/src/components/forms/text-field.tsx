import type { ComponentProps } from "react";
import { FormField, type FieldDetails } from "@/components/forms/form-field";
import { Input } from "@/components/ui/input";

export type TextFieldProps = ComponentProps<typeof Input> & FieldDetails & { fieldClassName?: string };

export function TextField({
  label, description, error, fieldClassName, id, required, disabled,
  "aria-describedby": describedBy, "aria-invalid": invalid, ...props
}: TextFieldProps) {
  return (
    <FormField
      {...{ label, description, error, id, required, disabled, describedBy, invalid }}
      className={fieldClassName}
    >
      {(control) => <Input {...props} {...control} required={required} disabled={disabled} />}
    </FormField>
  );
}
