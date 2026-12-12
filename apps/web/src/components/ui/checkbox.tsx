"use client";

import type { ComponentProps } from "react";
import * as CheckboxPrimitive from "@radix-ui/react-checkbox";
import { Check, Minus } from "lucide-react";
import { cn } from "@/lib/utils";

export function Checkbox({ className, ...props }: ComponentProps<typeof CheckboxPrimitive.Root>) {
  return (
    <CheckboxPrimitive.Root
      className={cn(
        "peer inline-grid size-6 shrink-0 place-items-center rounded-xs border border-input bg-background text-primary transition-surface duration-fast not-disabled:hover:bg-hover-background aria-invalid:border-destructive-border data-[state=checked]:border-primary data-[state=indeterminate]:border-primary disabled:cursor-not-allowed disabled:border-border disabled:bg-disabled disabled:text-disabled-foreground",
        className
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator className="group grid place-items-center" aria-hidden="true">
        <Check className="size-4 group-data-[state=indeterminate]:hidden" />
        <Minus className="hidden size-4 group-data-[state=indeterminate]:block" />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}
