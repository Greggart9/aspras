import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";
import { getServerApiBaseUrl } from "./src/lib/server-api-url";

const apiInternalUrl = getServerApiBaseUrl();

const sharedConfig: NextConfig = {
  async rewrites() {
    return [
      {
        source: "/api/v1/:path*",
        destination: `${apiInternalUrl}/api/v1/:path*`
      }
    ];
  },
  async headers() {
    const baseSecurityHeaders = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" }
    ];
    const tokenPageHeaders = [
      { key: "Referrer-Policy", value: "no-referrer" },
      { key: "Cache-Control", value: "no-store, max-age=0" }
    ];
    return [
      { source: "/(.*)", headers: baseSecurityHeaders },
      { source: "/activate-account", headers: tokenPageHeaders },
      { source: "/reset-password", headers: tokenPageHeaders }
    ];
  }
};

export default function config(phase: string): NextConfig {
  if (phase === PHASE_DEVELOPMENT_SERVER) {
    // Register development-only showcase routes only in development.
    return {
      ...sharedConfig,
      distDir: ".next-dev",
      pageExtensions: ["dev.tsx", "tsx", "ts", "jsx", "js"]
    };
  }

  return sharedConfig;
}
