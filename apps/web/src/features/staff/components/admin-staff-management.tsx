"use client";

import Link from "next/link";
import { UserPlus } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/routes";
import { StaffSummary } from "@/features/staff/components/staff-summary";
import { StaffTable } from "@/features/staff/components/staff-table";

export function AdminStaffManagement() {
  return (
    <section className="space-y-dashboard-gap">
      <PageHeader
        title="Academic staff"
        description="Manage academic staff records and institutional accounts."
        primaryAction={
          <Button asChild leadingIcon={<UserPlus aria-hidden="true" className="size-4" />}>
            <Link href={routes.admin.addStaff}>Add academic staff</Link>
          </Button>
        }
      />
      <StaffSummary />
      <StaffTable />
    </section>
  );
}
