import type { ComponentProps } from "react";
import { Badge } from "@/components/ui/badge";

type BadgeProps = ComponentProps<typeof Badge>;
const statuses = {
  active: { label: "Active", variant: "success" },
  archived: { label: "Archived", variant: "neutral" },
  inactive: { label: "Inactive", variant: "neutral" },
  invited: { label: "Invited", variant: "info" },
  draft: { label: "Draft", variant: "neutral" },
  pending: { label: "Pending", variant: "warning" },
  verified: { label: "Verified", variant: "success" },
  rejected: { label: "Rejected", variant: "destructive" }
} as const satisfies Record<string, { label: string; variant: BadgeProps["variant"] }>;

export type Status = keyof typeof statuses;
export type StatusBadgeProps = Omit<BadgeProps, "children"> & { status: Status; label?: string };

export function StatusBadge({ status, label, variant, ...props }: StatusBadgeProps) {
  const defaults = statuses[status];
  return <Badge variant={variant ?? defaults.variant} {...props}>{label ?? defaults.label}</Badge>;
}
