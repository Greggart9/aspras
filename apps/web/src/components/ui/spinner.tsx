import type { ComponentProps } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { LoaderCircle } from "lucide-react";
import { cn } from "@/lib/utils";

const spinnerVariants = cva("inline-flex shrink-0 items-center justify-center", {
  variants: { size: { sm: "size-3", default: "size-4", lg: "size-6" } },
  defaultVariants: { size: "default" }
});

export function Spinner({ className, label, size, ...props }: ComponentProps<"span"> &
  VariantProps<typeof spinnerVariants> & { label?: string }) {
  return (
    <span
      {...props}
      className={cn(spinnerVariants({ size }), className)}
      role={label ? "status" : undefined}
      aria-hidden={label ? undefined : true}
    >
      <LoaderCircle aria-hidden="true" className="size-full motion-safe:animate-spin" />
      {label && <span className="sr-only">{label}</span>}
    </span>
  );
}
