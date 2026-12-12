import type { Metadata } from "next";
import { AdminStaffManagement } from "@/features/staff/components/admin-staff-management";

export const metadata: Metadata = {
  title: "Academic staff | ASPRAS"
};

export default function AdminStaffPage() {
  return <AdminStaffManagement />;
}
