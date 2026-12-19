import { useEffect, useEffectEvent, useState } from "react";
import { localProgress, progressKey } from "@/lib/world/progress";
import type { Filter } from "@/lib/world/discovery";

export function useDiscovery(target = "") {
  const [card, setCard] = useState(target);
  const [query, setQuery] = useState("");
  const [area, setArea] = useState("");
  const [filter, setFilter] = useState<Filter>("All");

  function reset() {
    setCard("");
    setQuery("");
    setArea("");
    setFilter("All");
  }

  return { card, setCard, query, area, filter, setQuery, setArea, setFilter, reset };
}

export type DiscoverySearch = ReturnType<typeof useDiscovery>;

export function useSharedSaves(id: string, saved: string[], patch: (update: { saved: string[] }) => void) {
  const sync = useEffectEvent((event: StorageEvent) => {
    if (event.key !== progressKey(id) || !event.newValue) return;
    const latest = localProgress(id);
    if (!latest || (latest.saved.length === saved.length && latest.saved.every((slug, i) => slug === saved[i]))) return;
    patch({ saved: latest.saved });
  });

  useEffect(() => {
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
}
