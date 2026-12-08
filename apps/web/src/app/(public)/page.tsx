import { PagePlaceholder } from "@/components/shared/page-placeholder";
import { SystemStatus } from "@/components/shared/system-status";

export default function Page() {
  return (
    <div className="space-y-6">
      <PagePlaceholder
        title="Academic research discovery"
        description="Public homepage and expertise search."
      />
      {process.env.NODE_ENV === "development" && <SystemStatus />}
    </div>
  );
}
