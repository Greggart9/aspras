"use client";

import type { ComponentProps } from "react";
import { FormField, type FieldDetails } from "@/components/forms/form-field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export type SelectFieldProps = ComponentProps<typeof Select> & FieldDetails & {
  options: readonly SelectOption[];
  placeholder?: string;
  emptyMessage?: string;
  triggerProps?: Omit<ComponentProps<typeof SelectTrigger>, "children" | "disabled">;
  className?: string;
};

export function SelectField({
  label, description, error, options, placeholder = "Select an option", emptyMessage = "No options available.",
  className, disabled, required, triggerProps, ...props
}: SelectFieldProps) {
  const empty = options.length === 0;
  const { id, "aria-describedby": describedBy, "aria-invalid": invalid, ...trigger } = triggerProps ?? {};

  return (
    <FormField
      {...{ label, error, id, required, describedBy, invalid, className }}
      description={empty ? <>{description}{description != null && " "}{emptyMessage}</> : description}
      disabled={disabled || empty}
    >
      {(control) => (
        <Select {...props} required={required} disabled={disabled || empty}>
          <SelectTrigger {...trigger} {...control}>
            <SelectValue placeholder={empty ? emptyMessage : placeholder} />
          </SelectTrigger>
          <SelectContent>
            {options.map((option) => (
              <SelectItem key={option.value} value={option.value} disabled={option.disabled}>{option.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </FormField>
  );
}
