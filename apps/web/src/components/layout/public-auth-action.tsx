"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/routes";
import { getPortalHomeForRole, useAuth } from "@/features/auth/hooks/use-auth";

export function PublicAuthAction({
  className,
  onNavigate
}: {
  className?: string;
  onNavigate?: () => void;
}) {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div
        aria-hidden="true"
        className={`h-10 w-24 rounded-md bg-muted ${className ?? ""}`}
      />
    );
  }

  if (user) {
    return (
      <Button asChild className={className}>
        <Link href={getPortalHomeForRole(user.role)} onClick={onNavigate}>
          Go to dashboard
        </Link>
      </Button>
    );
  }

  return (
    <Button asChild className={className}>
      <Link href={routes.login} onClick={onNavigate}>
        Sign in
      </Link>
    </Button>
  );
}
