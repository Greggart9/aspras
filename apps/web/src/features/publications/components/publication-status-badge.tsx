import { StatusBadge } from "@/components/shared/status-badge";
import {
  PUBLICATION_STATUS_LABELS,
  type PublicationStatus
} from "@/features/publications/constants";

const statusMap = {
  DRAFT: "draft",
  PENDING: "pending",
  VERIFIED: "verified",
  REJECTED: "rejected"
} as const;

export function PublicationStatusBadge({ status }: { status: PublicationStatus }) {
  return <StatusBadge status={statusMap[status]} label={PUBLICATION_STATUS_LABELS[status]} />;
}
