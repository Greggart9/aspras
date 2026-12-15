"use client";

import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import type { PortalContext } from "@/config/roles";

export interface DashboardUser {
  name: string;
  roleLabel: string;
  avatarUrl?: string | null;
}

interface DashboardUserMenuProps {
  user: DashboardUser;
  portal: Pick<PortalContext, "profile" | "settings">;
  onSignOut?: () => void;
}

export function DashboardUserMenu({ user, portal, onSignOut }: DashboardUserMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" className="group max-w-full gap-2 px-2">
          <UserAvatar name={user.name} src={user.avatarUrl} size="sm" decorative />
          <span className="hidden max-w-36 truncate sm:inline">{user.name}</span>
          <span className="sr-only sm:hidden">{user.name} account menu</span>
          <span className="sr-only hidden sm:inline"> account menu</span>
          <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-muted-foreground transition-transform duration-fast group-data-[state=open]:rotate-180" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>
          <span className="block wrap-anywhere text-body-md text-foreground">{user.name}</span>
          <span className="block wrap-anywhere text-muted-foreground">{user.roleLabel}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {portal.profile && (
          <DropdownMenuItem asChild><Link className="no-underline" href={portal.profile}>My profile</Link></DropdownMenuItem>
        )}
        <DropdownMenuItem asChild><Link className="no-underline" href={portal.settings}>Account settings</Link></DropdownMenuItem>
        {onSignOut && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={onSignOut}>Sign out</DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
