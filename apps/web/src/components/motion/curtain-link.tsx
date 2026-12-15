"use client";

import Link from "next/link";
import type { ComponentProps } from "react";
import { useNavigationTransition } from "@/providers/navigation-transition-provider";

type CurtainLinkProps = Omit<ComponentProps<typeof Link>, "href" | "onNavigate"> & {
  href: string;
};

export default function CurtainLink({ href, replace, scroll, ...props }: CurtainLinkProps) {
  const startTransition = useNavigationTransition();

  return (
    <Link
      {...props}
      href={href}
      replace={replace}
      scroll={scroll}
      onNavigate={(event) => {
        if (startTransition({ href, replace, scroll })) event.preventDefault();
      }}
    />
  );
}
