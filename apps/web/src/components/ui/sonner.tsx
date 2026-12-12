"use client";

import { Toaster as Sonner, type ToasterProps } from "sonner";
import { cn } from "@/lib/utils";

export { toast } from "sonner";

export function Toaster({ className, ...props }: ToasterProps) {
  return <Sonner theme="light" richColors position="top-right" {...props} className={cn("app-toaster", className)} />;
}
