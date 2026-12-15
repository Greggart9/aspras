import type { Metadata } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import { Toaster } from "@/components/ui/sonner";
import { site } from "@/config/site";
import { NavigationTransitionProvider } from "@/providers/navigation-transition-provider";
import { QueryProvider } from "@/providers/query-provider";
import "./globals.css";

const inter = localFont({
  src: "./fonts/InterVariable.woff2",
  weight: "100 900",
  display: "swap",
  variable: "--font-inter",
  fallback: ["system-ui", "sans-serif"]
});

export const metadata: Metadata = {
  title: site.name,
  description: site.description,
  icons: { icon: "/favicon.ico" }
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={inter.variable}>
      <body>
        <QueryProvider>
          <NavigationTransitionProvider>
            {children}
            <Toaster />
          </NavigationTransitionProvider>
        </QueryProvider>
      </body>
    </html>
  );
}
