"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { FormField } from "@/components/forms/form-field";
import type { TextFieldProps } from "@/components/forms/text-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export function PasswordField({
  label, description, error, fieldClassName, className, id, required, disabled, autoComplete = "current-password",
  "aria-describedby": describedBy, "aria-invalid": invalid, ...props
}: Omit<TextFieldProps, "type">) {
  const [visible, setVisible] = useState(false);

  return (
    <FormField
      {...{ label, description, error, id, required, disabled, describedBy, invalid }}
      className={fieldClassName}
    >
      {(control) => (
        <div className="relative">
          <Input
            {...props}
            {...control}
            required={required}
            disabled={disabled}
            autoComplete={autoComplete}
            type={visible ? "text" : "password"}
            className={cn("pr-12", className)}
          />
          <Button
            variant="ghost"
            size="icon"
            className="absolute inset-y-0 right-0 rounded-l-none -outline-offset-2"
            aria-controls={control.id}
            aria-label={visible ? "Hide password" : "Show password"}
            disabled={disabled}
            onClick={() => setVisible(!visible)}
          >
            {visible ? <EyeOff aria-hidden="true" className="size-4" /> : <Eye aria-hidden="true" className="size-4" />}
          </Button>
        </div>
      )}
    </FormField>
  );
}
