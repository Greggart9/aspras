import type { Metadata } from "next";
import { AdminPublicationReview } from "@/features/publications/components/admin-publication-review";

export const metadata: Metadata = {
  title: "Publication review | ASPRAS"
};

export default async function AdminPublicationReviewPage({
  params
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <AdminPublicationReview publicationId={id} />;
}
