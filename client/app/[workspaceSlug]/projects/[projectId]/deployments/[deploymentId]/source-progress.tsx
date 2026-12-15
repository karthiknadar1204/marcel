"use client";

import { useRouter } from "next/navigation";
import { useEffect, useTransition } from "react";
import { Spinner } from "@/components/ui/spinner";

export function SourceProgress({ queued }: { queued: boolean }) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();

  useEffect(() => {
    if (refreshing) return;
    function refresh() {
      if (!document.hidden) startRefresh(() => router.refresh());
    }
    const timer = window.setInterval(refresh, 3000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [refreshing, router]);

  return <><Spinner aria-hidden="true" />{queued ? "Waiting for a worker" : "Fetching and verifying source…"}</>;
}
