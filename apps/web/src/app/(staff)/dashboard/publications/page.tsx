import type { Metadata } from "next";
import { StaffPublicationManagement } from "@/features/publications/components/staff-publication-management";

export const metadata: Metadata = {
  title: "My publications | ASPRAS"
};

export default function StaffPublicationsPage() {
  return <StaffPublicationManagement />;
}
