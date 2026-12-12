import type { Metadata } from "next";
import { AcademicProfile } from "@/features/profile/components/academic-profile";

export const metadata: Metadata = {
  title: "My profile | ASPRAS"
};

export default function StaffProfilePage() {
  return <AcademicProfile />;
}
