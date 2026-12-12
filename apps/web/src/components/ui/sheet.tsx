"use client";

import type { ComponentProps } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { cva, type VariantProps } from "class-variance-authority";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogFooter, DialogHeader, DialogOverlay, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export const Sheet = DialogPrimitive.Root;
export const SheetTrigger = DialogPrimitive.Trigger;
export const SheetClose = DialogPrimitive.Close;
export const SheetTitle = DialogTitle;
export const SheetDescription = DialogDescription;
export const SheetFooter = DialogFooter;
export const SheetHeader = DialogHeader;

const sheetVariants = cva(
  "fixed z-50 grid content-start gap-4 overflow-y-auto border-border bg-card p-card-padding text-card-foreground shadow-lg",
  {
    variants: {
      side: {
        left: "inset-y-0 left-0 w-full max-w-auth border-r",
        right: "inset-y-0 right-0 w-full max-w-auth border-l",
        top: "inset-x-0 top-0 max-h-[90dvh] border-b",
        bottom: "inset-x-0 bottom-0 max-h-[90dvh] border-t"
      }
    },
    defaultVariants: { side: "right" }
  }
);

export function SheetContent({ className, side, children, ...props }:
  ComponentProps<typeof DialogPrimitive.Content> & VariantProps<typeof sheetVariants>) {
  return (
    <DialogPrimitive.Portal>
      <DialogOverlay />
      <DialogPrimitive.Content className={cn(sheetVariants({ side }), className)} {...props}>
        {children}
        <SheetClose asChild>
          <Button variant="ghost" size="icon" className="absolute top-2 right-2" aria-label="Close">
            <X aria-hidden="true" className="size-4" />
          </Button>
        </SheetClose>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}
