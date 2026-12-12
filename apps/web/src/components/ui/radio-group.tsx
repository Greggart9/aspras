"use client";

import type { ComponentProps } from "react";
import * as RadioGroupPrimitive from "@radix-ui/react-radio-group";
import { cn } from "@/lib/utils";

export function RadioGroup({ className, ...props }: ComponentProps<typeof RadioGroupPrimitive.Root>) {
  return <RadioGroupPrimitive.Root className={cn("grid gap-field-gap", className)} {...props} />;
}

export function RadioGroupItem({ className, ...props }: ComponentProps<typeof RadioGroupPrimitive.Item>) {
  return (
    <RadioGroupPrimitive.Item
      className={cn(
        "peer inline-grid size-6 shrink-0 place-items-center rounded-full border border-input bg-background text-primary transition-surface duration-fast not-disabled:hover:bg-hover-background data-[state=checked]:border-primary aria-invalid:border-destructive-border disabled:cursor-not-allowed disabled:border-border disabled:bg-disabled disabled:text-disabled-foreground",
        className
      )}
      {...props}
    >
      <RadioGroupPrimitive.Indicator aria-hidden="true" className="size-3 rounded-full bg-current" />
    </RadioGroupPrimitive.Item>
  );
}
