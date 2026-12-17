"use client";

import { Toaster as Sonner, type ToasterProps } from "sonner";
import { cn } from "@/lib/utils";
import { useTheme } from "@/providers/theme-provider";

export { toast } from "sonner";

export function Toaster({ className, ...props }: ToasterProps) {
  const { resolvedTheme } = useTheme();
  return (
    <Sonner
      theme={resolvedTheme}
      richColors
      position="top-right"
      {...props}
      className={cn("app-toaster", className)}
    />
  );
}
