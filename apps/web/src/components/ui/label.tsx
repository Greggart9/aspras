"use client";

import type { ComponentProps } from "react";
import * as LabelPrimitive from "@radix-ui/react-label";
import { cn } from "@/lib/utils";

export function Label({
  className,
  ...props
}: ComponentProps<typeof LabelPrimitive.Root>) {
  return (
    <LabelPrimitive.Root
      className={cn(
        "text-body-md font-medium text-foreground peer-disabled:cursor-not-allowed peer-disabled:text-disabled-foreground",
        className
      )}
      {...props}
    />
  );
}
