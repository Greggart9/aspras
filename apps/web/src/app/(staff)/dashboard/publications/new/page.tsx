import type { Metadata } from "next";
import { CreatePublicationView } from "@/features/publications/components/create-publication-view";

export const metadata: Metadata = {
  title: "Add publication | ASPRAS"
};

export default function CreatePublicationPage() {
  return <CreatePublicationView />;
}
