import type { NextConfig } from "next";

import { backendOrigin } from "./lib/backend";

const nextConfig: NextConfig = {
  async rewrites() {
    return [
      "/api/projects/:id/analytics/:path*", "/api/event", "/api/v1/:path*", "/api/webhooks/:path*",
      "/api/world/:path*", "/api/share/:path*", "/oauth/:path*", "/mcp", "/.well-known/oauth-protected-resource/:path*",
      "/.well-known/oauth-authorization-server/:path*", "/.well-known/openid-configuration",
      "/api/auth/:path*", "/api/github/source/:path*", "/api/github/repositories/:page", "/api/projects/:id/archive"].map(source => ({
      source, destination: backendOrigin + source,
    }));
  },
  devIndicators: false,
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
