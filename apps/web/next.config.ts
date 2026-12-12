import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

const apiInternalUrl = (process.env.API_INTERNAL_URL ?? "http://127.0.0.1:4000").replace(/\/+$/, "");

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
    const tokenPageHeaders = [
      { key: "Referrer-Policy", value: "no-referrer" },
      { key: "Cache-Control", value: "no-store, max-age=0" }
    ];
    return [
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
      pageExtensions: ["dev.tsx", "tsx", "ts", "jsx", "js"]
    };
  }

  return sharedConfig;
}
