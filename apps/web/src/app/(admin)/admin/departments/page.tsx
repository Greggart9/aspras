import type { Metadata } from "next";
import { Suspense } from "react";
import { RouteLoading } from "@/components/layout/route-loading";
import { OrganizationManagement } from "@/features/departments/components/organization-management";

export const metadata: Metadata = {
  title: "Academic structure | ASPRAS"
};

export default function AdminDepartmentsPage() {
  return (
    <Suspense fallback={<RouteLoading />}>
      <OrganizationManagement />
    </Suspense>
  );
}
