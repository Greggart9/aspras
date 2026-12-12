"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { DashboardLayout } from "@/components/layout/dashboard-layout";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { DashboardNavItem } from "@/config/navigation.types";
import type { PortalContext } from "@/config/roles";
import { routes } from "@/config/routes";
import { useAuth, useLogout } from "@/features/auth/hooks/use-auth";
import type { AuthUser } from "@/features/auth/types";

interface AuthenticatedDashboardShellProps {
  children: ReactNode;
  navigation: readonly DashboardNavItem[];
  portal: PortalContext;
  initialUser: AuthUser;
}

export function AuthenticatedDashboardShell({
  children,
  navigation,
  portal,
  initialUser
}: AuthenticatedDashboardShellProps) {
  const router = useRouter();
  const { user } = useAuth({ initialUser });
  const logout = useLogout();

  useEffect(() => {
    if (user === null) {
      router.replace(routes.login);
      router.refresh();
    }
  }, [user, router]);

  const activeUser = user ?? initialUser;
  const signOut = () => {
    if (!logout.isPending) logout.mutate();
  };

  return (
    <DashboardLayout
      navigation={navigation}
      portal={portal}
      user={{
        name: activeUser.displayName,
        roleLabel: activeUser.role === "ADMIN" ? "University administrator" : "Academic staff",
        avatarUrl: activeUser.avatarUrl
      }}
      onSignOut={signOut}
    >
      {logout.isError && (
        <Alert variant="destructive" className="items-center justify-between gap-4">
          <div role="alert">
            <AlertTitle>Sign-out failed</AlertTitle>
            <AlertDescription>You may still be signed in. Try signing out again.</AlertDescription>
          </div>
          <Button variant="outline" size="sm" onClick={signOut}>Retry sign-out</Button>
        </Alert>
      )}
      {children}
    </DashboardLayout>
  );
}
