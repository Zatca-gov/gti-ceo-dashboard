import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Allow hydration/HMR when the app is opened via 127.0.0.1 in local dev.
  allowedDevOrigins: ["127.0.0.1"],
  devIndicators: false,
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  async headers() {
    // Security headers (audit F8/F16). CSP starts in report-only mode so
    // nothing can break visually; enforce it after checking the browser
    // console on the live site shows no violations. frame-ancestors in
    // report-only CSP does not block framing yet, so X-Frame-Options
    // SAMEORIGIN is enforced now (the site is never framed by others).
    const security = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "SAMEORIGIN" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      {
        key: "Permissions-Policy",
        value: "camera=(), microphone=(), geolocation=(), payment=()",
      },
      {
        key: "Strict-Transport-Security",
        value: "max-age=63072000; includeSubDomains",
      },
      {
        key: "Content-Security-Policy-Report-Only",
        value: [
          "default-src 'self'",
          "script-src 'self' 'unsafe-inline'",
          "style-src 'self' 'unsafe-inline'",
          "img-src 'self' data: blob:",
          "font-src 'self' data:",
          "media-src 'self'",
          "connect-src 'self' https://formsubmit.co",
          "form-action 'self' https://formsubmit.co",
          "frame-ancestors 'self'",
          "base-uri 'self'",
          "object-src 'none'",
        ].join("; "),
      },
    ];
    return [
      { source: "/sw.js", headers: [
        { key: "Content-Type", value: "application/javascript; charset=utf-8" },
        { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
        { key: "Service-Worker-Allowed", value: "/dashboard" },
      ]},
      { source: "/manifest.webmanifest", headers: [
        { key: "Content-Type", value: "application/manifest+json; charset=utf-8" },
        { key: "Cache-Control", value: "public, max-age=3600" },
      ]},
      { source: "/:path*", headers: security },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
