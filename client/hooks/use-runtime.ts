import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import useSWR, { useSWRConfig } from "swr";
import useSWRInfinite from "swr/infinite";
import type { CdnMetrics, RuntimePage, View } from "@/types/runtime";
import { readRuntime } from "@/lib/runtime";

export function changeFilters(values: Record<string, string>) {
  const params = new URLSearchParams(window.location.search);
  for (const [key, value] of Object.entries(values)) {
    if (value) params.set(key, value);
    else params.delete(key);
  }
  window.history.replaceState(null, "", window.location.pathname + (params.size ? "?" + params : ""));
}

export function useRuntime(id: string, view: View) {
  const params = useSearchParams();
  const selected = params.get("request");
  const { mutate: revalidate } = useSWRConfig();
  const [live, setLive] = useState(false);
  const [offline, setOffline] = useState(false);
  const query = new URLSearchParams(params);
  for (const key of ["request", "span", "view", "cursor", "traced"]) query.delete(key);
  if (view === "traces") query.set("traced", "1");
  if (!query.has("range")) query.set("range", view === "observability" ? "720" : "30");
  const endpoint = `/api/projects/${id}/runtime`;
  const url = endpoint + "?" + query;
  const showCdn = view === "observability" && query.get("environment") !== "preview";
  const cdn = useSWR<CdnMetrics>(showCdn ? endpoint + "/cdn?range=" + query.get("range") : null, readRuntime, {
    revalidateOnFocus: false, shouldRetryOnError: false, refreshInterval: live ? 60_000 : 0,
  });
  const { data, error, mutate, isValidating, setSize } = useSWRInfinite<RuntimePage>(
    (index, previous) => index === 0 ? url : previous?.next ? url + "&cursor=" + previous.next : null,
    readRuntime, { revalidateOnFocus: false, shouldRetryOnError: false, revalidateFirstPage: false },
  );

  useEffect(() => {
    if (!live) return;
    const stream = new EventSource(endpoint + "/events");
    let timer: ReturnType<typeof setTimeout> | undefined;
    stream.onmessage = () => {
      setOffline(false);
      if (timer) return;
      timer = setTimeout(() => {
        timer = undefined;
        void mutate();
        if (selected) void revalidate(`${endpoint}/${encodeURIComponent(selected)}`);
      }, 350);
    };
    stream.onerror = () => setOffline(true);
    return () => { clearTimeout(timer); stream.close(); };
  }, [live, endpoint, mutate, selected, revalidate]);

  return {
    query, params, endpoint, live, offline, setLive, error, isValidating: isValidating || cdn.isValidating,
    cdn: showCdn ? { data: cdn.data, failed: !!cdn.error } : null,
    refresh: () => Promise.allSettled([mutate(), showCdn && cdn.mutate()]),
    stats: data?.[0]?.stats,
    rows: data?.flatMap(page => page.rows) ?? [],
    more: data?.at(-1)?.next ? () => setSize(size => size + 1) : null,
  };
}
