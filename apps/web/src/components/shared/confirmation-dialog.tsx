"use client";

import { useEffect, useRef, useState, type ReactElement, type RefObject } from "react";
import { FormError } from "@/components/forms/form-error";
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogTitle, AlertDialogTrigger
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

export interface ConfirmationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  failureMessage?: string;
  variant?: "default" | "destructive";
  trigger?: ReactElement;
  returnFocusRef?: RefObject<HTMLElement | null>;
  onConfirm: () => void | Promise<void>;
  onCancel?: () => void;
  className?: string;
}

export function ConfirmationDialog({
  open, onOpenChange, title, description, confirmLabel, cancelLabel = "Cancel",
  failureMessage = "The action could not be completed. Try again.",
  variant = "default", trigger, returnFocusRef, onConfirm, onCancel, className
}: ConfirmationDialogProps) {
  const inFlight = useRef(false);
  const confirmButton = useRef<HTMLButtonElement>(null);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!open && failed) setFailed(false);
    if (open && failed && !pending) confirmButton.current?.focus();
  }, [open, failed, pending]);

  async function confirm() {
    if (inFlight.current) return;
    inFlight.current = true;
    setFailed(false);
    setPending(true);

    try {
      await onConfirm();
    } catch {
      setFailed(true);
      return;
    } finally {
      inFlight.current = false;
      setPending(false);
    }

    onOpenChange(false);
  }

  function changeOpen(nextOpen: boolean) {
    if (inFlight.current) return;
    setFailed(false);
    if (!nextOpen) onCancel?.();
    onOpenChange(nextOpen);
  }

  return (
    <AlertDialog open={open} onOpenChange={changeOpen}>
      {trigger && <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>}
      <AlertDialogContent
        className={className}
        onEscapeKeyDown={(event) => {
          if (inFlight.current) event.preventDefault();
        }}
        onCloseAutoFocus={(event) => {
          if (!returnFocusRef?.current) return;
          event.preventDefault();
          returnFocusRef.current.focus();
        }}
      >
        <div className="space-y-1">
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </div>
        {pending && <p role="status" className="sr-only">Action in progress.</p>}
        {failed && <FormError>{failureMessage}</FormError>}
        <AlertDialogFooter>
          <AlertDialogCancel asChild>
            <Button variant="outline" disabled={pending}>{cancelLabel}</Button>
          </AlertDialogCancel>
          <Button ref={confirmButton} variant={variant} isLoading={pending} onClick={confirm}>{confirmLabel}</Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
