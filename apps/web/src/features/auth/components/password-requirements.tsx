import { CheckCircle2, Circle } from "lucide-react";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@/features/auth/schemas";
import { cn } from "@/lib/utils";

interface PasswordRequirementsProps {
  password?: string;
  className?: string;
}

export function PasswordRequirements({ password = "", className }: PasswordRequirementsProps) {
  const meetsMin = password.length >= PASSWORD_MIN_LENGTH;
  const meetsMax = password.length <= PASSWORD_MAX_LENGTH;

  return (
    <div
      className={cn(
        "rounded-md border border-border bg-surface p-3 text-body-sm text-muted-foreground",
        className
      )}
    >
      <p className="font-medium text-foreground">Password requirements</p>
      <ul className="mt-2 space-y-1">
        <li className="flex items-center gap-2">
          {meetsMin ? (
            <CheckCircle2 aria-hidden="true" className="size-4 shrink-0 text-success" />
          ) : (
            <Circle aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
          )}
          <span className={meetsMin ? "text-success-foreground" : undefined}>
            At least {PASSWORD_MIN_LENGTH} characters (spaces and Unicode allowed)
          </span>
        </li>
        <li className="flex items-center gap-2">
          {meetsMax && password.length > 0 ? (
            <CheckCircle2 aria-hidden="true" className="size-4 shrink-0 text-success" />
          ) : (
            <Circle aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
          )}
          <span className={!meetsMax ? "text-destructive" : undefined}>
            At most {PASSWORD_MAX_LENGTH} characters; avoid common phrases
          </span>
        </li>
      </ul>
    </div>
  );
}
