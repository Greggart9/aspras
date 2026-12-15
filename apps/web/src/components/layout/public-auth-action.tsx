"use client";

import Link from "@/components/motion/curtain-link";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/routes";
import { getPortalHomeForRole, useAuth } from "@/features/auth/hooks/use-auth";
import { cn } from "@/lib/utils";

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
        className={cn("h-9 w-24 rounded-md bg-muted", className)}
      />
    );
  }

  return (
    <Button asChild size="sm" className={cn("min-w-24 px-4", className)}>
      <Link
        href={user ? getPortalHomeForRole(user.role) : routes.login}
        onClick={(event) => {
          if (!event.defaultPrevented && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && event.button === 0) {
            onNavigate?.();
          }
        }}
      >
        {user ? "Dashboard" : "Sign in"}
      </Link>
    </Button>
  );
}
