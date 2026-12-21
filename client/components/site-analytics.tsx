"use client";

import { Analytics, type BeforeSendEvent } from "@vercel/analytics/next";

function beforeSend(event: BeforeSendEvent) {
  const url = new URL(event.url);
  if (url.pathname === "/device" || url.pathname.startsWith("/share/")) return null;

  url.search = "";
  url.hash = "";
  if (/^\/[^/]+-\d+(?=\/|$)/.test(url.pathname)) {
    url.pathname = url.pathname
      .replace(/^\/[^/]+/, "/[workspaceSlug]")
      .replace(/\/projects\/[^/]+/, "/projects/[projectId]")
      .replace(/\/deployments\/[^/]+/, "/deployments/[deploymentId]");
  }
  return { ...event, url: url.href };
}

export function SiteAnalytics() {
  return <Analytics beforeSend={beforeSend} />;
}
