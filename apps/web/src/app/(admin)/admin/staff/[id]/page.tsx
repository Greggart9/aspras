import type { Metadata } from "next";
import { Suspense } from "react";
import { RouteLoading } from "@/components/layout/route-loading";
import { StaffDetails } from "@/features/staff/components/staff-details";

export const metadata: Metadata = {
  title: "Staff details | ASPRAS"
};

export default async function AdminStaffDetailsPage({
  params
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <Suspense fallback={<RouteLoading />}>
      <StaffDetails staffId={id} />
    </Suspense>
  );
}
