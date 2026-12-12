import type { Metadata } from "next";
import { AdminPublicationManagement } from "@/features/publications/components/admin-publication-management";

export const metadata: Metadata = {
  title: "Research publications | ASPRAS"
};

export default function AdminPublicationsPage() {
  return <AdminPublicationManagement />;
}
