"use client";

import { useQuery } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { fetchApiHealth, fetchApiReadiness } from "@/services/api-client";

export function SystemStatus() {
  const healthQuery = useQuery({
    queryKey: ["system-health"],
    queryFn: fetchApiHealth,
    retry: false,
    refetchOnWindowFocus: false
  });

  const readyQuery = useQuery({
    queryKey: ["system-ready"],
    queryFn: fetchApiReadiness,
    retry: false,
    refetchOnWindowFocus: false
  });

  const apiConnected = healthQuery.isSuccess && healthQuery.data.status === "ok";
  const dbReady = readyQuery.isSuccess && readyQuery.data.data.checks.database.status === "up";
  const intelligenceReady =
    readyQuery.isSuccess && readyQuery.data.data.checks.intelligence.status === "up";

  return (
    <Card className="border-dashed">
      <CardHeader>
        <h2 className="text-heading-6">Development System Status</h2>
        <CardDescription>
          Live service connectivity check via the Express API (visible in development only).
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex flex-wrap gap-2">
          <Badge variant={healthQuery.isLoading ? "muted" : apiConnected ? "success" : "destructive"}>
            Express API: {healthQuery.isLoading ? "Checking…" : apiConnected ? "Connected" : "Unavailable"}
          </Badge>
          <Badge variant={readyQuery.isLoading ? "muted" : dbReady ? "success" : "warning"}>
            PostgreSQL: {readyQuery.isLoading ? "Checking…" : dbReady ? "Connected" : "Unavailable"}
          </Badge>
          <Badge variant={readyQuery.isLoading ? "muted" : intelligenceReady ? "success" : "warning"}>
            Intelligence API:{" "}
            {readyQuery.isLoading ? "Checking…" : intelligenceReady ? "Connected" : "Unavailable"}
          </Badge>
        </div>
      </CardContent>
    </Card>
  );
}
