"use client";

import { useRef } from "react";
import { Search, X } from "lucide-react";
import { FormField } from "@/components/forms/form-field";
import type { TextFieldProps } from "@/components/forms/text-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";

export type SearchFieldProps = Omit<TextFieldProps, "type" | "value" | "defaultValue" | "onChange" | "ref"> & {
  value: string;
  onValueChange: (value: string) => void;
  isLoading?: boolean;
  clearLabel?: string;
};

export function SearchField({
  label, description, error, fieldClassName, className, id, required, disabled, readOnly,
  "aria-describedby": describedBy, "aria-invalid": invalid,
  value, onValueChange, isLoading, clearLabel = "Clear search", ...props
}: SearchFieldProps) {
  const input = useRef<HTMLInputElement>(null);
  const canClear = value !== "" && !disabled && !readOnly;

  return (
    <FormField {...{ label, description, error, id, required, disabled, describedBy, invalid }} className={fieldClassName}>
      {(control) => (
        <div className="relative">
          <Search aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-3 my-auto size-4 text-muted-foreground" />
          <Input
            {...props}
            {...control}
            ref={input}
            value={value}
            onChange={(event) => onValueChange(event.currentTarget.value)}
            required={required}
            disabled={disabled}
            readOnly={readOnly}
            type="search"
            className={cn("pl-9 [&::-webkit-search-cancel-button]:appearance-none", canClear && "pr-12", isLoading && (canClear ? "pr-20" : "pr-9"), className)}
          />
          {isLoading && (
            <Spinner label="Searching" className={cn("pointer-events-none absolute inset-y-0 right-3 my-auto text-muted-foreground", canClear && "right-12")} />
          )}
          {canClear && (
            <Button
              variant="ghost"
              size="icon"
              className="absolute inset-y-0 right-0 rounded-l-none -outline-offset-2"
              aria-label={clearLabel}
              onClick={() => {
                onValueChange("");
                input.current?.focus();
              }}
            >
              <X aria-hidden="true" className="size-4" />
            </Button>
          )}
        </div>
      )}
    </FormField>
  );
}
