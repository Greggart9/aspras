import { AlertTriangle } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

export interface PublicationRejectionAlertProps {
  reason: string;
}

export function PublicationRejectionAlert({ reason }: PublicationRejectionAlertProps) {
  return (
    <Alert variant="destructive">
      <AlertTriangle aria-hidden="true" className="size-4" />
      <AlertTitle>Changes required</AlertTitle>
      <AlertDescription className="space-y-1.5">
        <p>
          Your publication was reviewed and returned for correction. Address the issues below before resubmitting.
        </p>
        <p className="whitespace-pre-line wrap-anywhere font-medium text-foreground">
          {reason}
        </p>
      </AlertDescription>
    </Alert>
  );
}
