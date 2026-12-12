import type { Metadata } from "next";
import { EditPublicationView } from "@/features/publications/components/edit-publication-view";

export const metadata: Metadata = {
  title: "Publication details | ASPRAS"
};

export default async function EditPublicationPage({
  params
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <EditPublicationView publicationId={id} />;
}
