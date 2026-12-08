import type { ReactNode } from "react";
import Link from "next/link";
import { Navigation } from "@/components/layout/navigation";
import { publicNavigation } from "@/config/navigation";
import { Button } from "@/components/ui/button";
export default function PublicLayout({ children }: { children: ReactNode }) { return <><header className="border-b"><div className="mx-auto flex max-w-(--content-width) flex-wrap items-center justify-between gap-4 p-4"><Link href="/" className="font-semibold text-primary">ASPRAS</Link><Navigation items={publicNavigation}/><Button asChild><Link href="/login">Sign in</Link></Button></div></header><main className="mx-auto max-w-(--content-width) p-6 md:p-10">{children}</main><footer className="border-t p-6 text-center text-sm text-muted-foreground">ASPRAS · Development scaffold</footer></>; }
