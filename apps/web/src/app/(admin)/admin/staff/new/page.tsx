import type { Metadata } from "next";
import { CreateStaffView } from "@/features/staff/components/create-staff-view";

export const metadata: Metadata = {
  title: "Add academic staff | ASPRAS"
};

export default function AdminNewStaffPage() {
  return <CreateStaffView />;
}
