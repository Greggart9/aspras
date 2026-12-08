import type { ReactNode } from "react";
import Link from "next/link";
export default function AuthLayout({ children }: { children: ReactNode }) { return <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center gap-6 p-6"><Link href="/" className="font-semibold text-primary">ASPRAS</Link>{children}</main>; }
