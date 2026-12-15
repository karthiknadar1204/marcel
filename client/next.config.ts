import type { NextConfig } from "next";

import { backendOrigin } from "./lib/backend";

const nextConfig: NextConfig = {
  async rewrites() {
    return ["/api/auth/:path*", "/api/github/source/:path*", "/api/github/repositories/:page", "/api/projects/:id/archive"].map(source => ({
      source, destination: backendOrigin + source,
    }));
  },
  experimental: {
    agentFeedback: true,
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
