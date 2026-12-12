"use client";

import { AlertTriangle } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import type { PublicStaffSearchMetadata } from "@/features/staff/public-types";

export interface SearchAvailabilityNoticeProps {
  search?: PublicStaffSearchMetadata;
}

export function SearchAvailabilityNotice({ search }: SearchAvailabilityNoticeProps) {
  if (!search?.fallbackUsed) {
    return null;
  }

  return (
    <Alert variant="warning" role="status" aria-live="polite">
      <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <div className="space-y-1">
        <AlertTitle>Intelligent search is temporarily unavailable</AlertTitle>
        <AlertDescription>
          Showing standard search results instead. Exact name, department, specialization, and
          keyword search remain available.
        </AlertDescription>
      </div>
    </Alert>
  );
}
