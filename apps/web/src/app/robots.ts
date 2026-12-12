import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/staff", "/publications"],
        disallow: [
          "/dashboard",
          "/admin",
          "/login",
          "/forgot-password",
          "/reset-password",
          "/activate-account",
          "/api/"
        ]
      }
    ]
  };
}
