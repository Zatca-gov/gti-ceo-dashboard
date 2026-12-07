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
