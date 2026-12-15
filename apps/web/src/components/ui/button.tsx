"use client";

import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";
import { Spinner } from "@/components/ui/spinner";

export const buttonVariants = cva(
  "relative inline-flex items-center justify-center gap-2 rounded-md text-center text-body-md font-medium no-underline transition-interactive duration-fast not-disabled:active:scale-[0.985] disabled:cursor-not-allowed disabled:border-border disabled:bg-disabled disabled:text-disabled-foreground aria-disabled:pointer-events-none aria-disabled:border-border aria-disabled:bg-disabled aria-disabled:text-disabled-foreground aria-busy:disabled:bg-loading-background aria-busy:disabled:text-loading-foreground",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground shadow-xs not-disabled:hover:bg-primary-hover not-disabled:active:bg-primary-active",
        secondary: "bg-secondary text-secondary-foreground not-disabled:hover:bg-secondary-hover not-disabled:active:bg-selected-background",
        outline: "border border-border-strong/80 bg-background text-foreground shadow-xs not-disabled:hover:border-border-strong not-disabled:hover:bg-hover-background not-disabled:active:bg-active-background",
        ghost: "text-foreground not-disabled:hover:bg-hover-background not-disabled:active:bg-active-background",
        destructive: "bg-destructive text-destructive-solid-foreground shadow-xs not-disabled:hover:bg-destructive-hover not-disabled:active:bg-destructive-hover",
        link: "min-h-0 px-0 py-0 text-link not-disabled:hover:text-link-hover not-disabled:hover:underline"
      },
      size: {
        default: "min-h-10 px-4 py-2",
        sm: "min-h-9 px-3.5 py-1.5 text-body-sm",
        lg: "min-h-11 px-5 py-2.5",
        icon: "size-9 p-0"
      }
    },
    defaultVariants: {
      variant: "default",
      size: "default"
    }
  }
);

export type ButtonProps = React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
    isLoading?: boolean;
    leadingIcon?: React.ReactNode;
    trailingIcon?: React.ReactNode;
  };

function blockActivation(event: React.SyntheticEvent) {
  event.preventDefault();
  event.stopPropagation();
}

export function Button({
  className,
  variant,
  size,
  asChild = false,
  isLoading = false,
  disabled = false,
  type = "button",
  leadingIcon,
  trailingIcon,
  children,
  "aria-busy": ariaBusy,
  ...props
}: ButtonProps) {
  const unavailable = disabled || isLoading;
  const classes = cn(buttonVariants({ variant, size }), className);
  const busy = isLoading || ariaBusy;

  function content(label: React.ReactNode) {
    return (
      <>
        <span className={cn("inline-flex min-w-0 items-center justify-center gap-2", isLoading && "opacity-0")}>
          {leadingIcon && <span aria-hidden="true" className="shrink-0">{leadingIcon}</span>}
          {label}
          {trailingIcon && <span aria-hidden="true" className="shrink-0">{trailingIcon}</span>}
        </span>
        {isLoading && (
          <span aria-hidden="true" className="pointer-events-none absolute inset-0 grid place-items-center">
            <Spinner />
          </span>
        )}
      </>
    );
  }

  if (asChild && React.isValidElement<React.ComponentProps<"button">>(children)) {
    const decorate = Boolean(isLoading || leadingIcon || trailingIcon);
    const nativeButton = children.type === "button";
    const child = decorate || unavailable || nativeButton
      ? React.cloneElement(children, {
          ...(nativeButton && { type: children.props.type ?? type, disabled: unavailable || children.props.disabled }),
          ...(decorate && { children: content(children.props.children) }),
          ...(unavailable && {
            "aria-disabled": true,
            tabIndex: -1,
            onClickCapture: blockActivation,
            onAuxClickCapture: blockActivation
          })
        })
      : children;
    return <Slot {...props} className={classes} aria-busy={busy || undefined}>{child}</Slot>;
  }

  return (
    <button {...props} type={type} className={classes} disabled={unavailable} aria-busy={busy || undefined}>
      {isLoading || leadingIcon || trailingIcon ? content(children) : children}
    </button>
  );
}
