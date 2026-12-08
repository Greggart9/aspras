"use client";

import { useQuery } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
  const dbReady = readyQuery.isSuccess && readyQuery.data.data.database;
  const intelligenceReady = readyQuery.isSuccess && readyQuery.data.data.intelligence;

  return (
    <Card className="border-dashed">
      <CardHeader>
        <CardTitle className="text-base">Development System Status</CardTitle>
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
