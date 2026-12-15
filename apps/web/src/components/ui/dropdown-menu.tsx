"use client";

import type { ComponentProps } from "react";
import * as MenuPrimitive from "@radix-ui/react-dropdown-menu";
import { cva, type VariantProps } from "class-variance-authority";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

export const DropdownMenu = MenuPrimitive.Root;
export const DropdownMenuTrigger = MenuPrimitive.Trigger;
export const DropdownMenuGroup = MenuPrimitive.Group;

const itemVariants = cva(
  "relative flex min-h-9 select-none items-center rounded-md px-2.5 py-1.5 text-body-md transition-colors duration-fast data-[highlighted]:bg-hover-background data-[disabled]:cursor-not-allowed data-[disabled]:text-disabled-foreground -outline-offset-2",
  {
    variants: { variant: { default: "text-popover-foreground", destructive: "text-destructive" } },
    defaultVariants: { variant: "default" }
  }
);

export function DropdownMenuContent({ className, align = "start", sideOffset = 6, ...props }:
  ComponentProps<typeof MenuPrimitive.Content>) {
  return (
    <MenuPrimitive.Portal>
      <MenuPrimitive.Content
        {...props}
        align={align}
        sideOffset={sideOffset}
        className={cn(
          "z-50 min-w-36 max-w-(--radix-dropdown-menu-content-available-width) max-h-(--radix-dropdown-menu-content-available-height) overflow-y-auto rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-md duration-fast data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[state=open]:ease-enter data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[state=closed]:ease-exit",
          className
        )}
      />
    </MenuPrimitive.Portal>
  );
}

export function DropdownMenuItem({ className, variant, ...props }:
  ComponentProps<typeof MenuPrimitive.Item> & VariantProps<typeof itemVariants>) {
  return <MenuPrimitive.Item className={cn(itemVariants({ variant }), className)} {...props} />;
}

export function DropdownMenuCheckboxItem({ className, children, ...props }: ComponentProps<typeof MenuPrimitive.CheckboxItem>) {
  return (
    <MenuPrimitive.CheckboxItem className={cn(itemVariants(), "pl-8", className)} {...props}>
      <MenuPrimitive.ItemIndicator className="absolute left-2" aria-hidden="true">
        <Check className="size-4" />
      </MenuPrimitive.ItemIndicator>
      {children}
    </MenuPrimitive.CheckboxItem>
  );
}

export function DropdownMenuLabel({ className, ...props }: ComponentProps<typeof MenuPrimitive.Label>) {
  return <MenuPrimitive.Label className={cn("px-2 py-1 text-caption font-semibold text-muted-foreground", className)} {...props} />;
}

export function DropdownMenuSeparator({ className, ...props }: ComponentProps<typeof MenuPrimitive.Separator>) {
  return <MenuPrimitive.Separator className={cn("my-1 h-px bg-border", className)} {...props} />;
}
