import { useEffect, useState } from "react";
import { studioDraft } from "@/lib/world/interior/draft";
import type { Furniture, Studio } from "@/lib/world/types";

export function useLayoutDraft(owner: string, studio: Studio, source: Furniture[]) {
  const [draft] = useState(() => studioDraft(owner, studio, source));
  const [initial] = useState(() => draft.restore() ?? source);
  const [items, setItems] = useState(initial);
  const [saved, setSaved] = useState<Furniture[] | null>(initial);
  const edited = items !== source;

  useEffect(() => {
    if (saved === items) return;
    const store = () => draft.update(edited ? items : null);
    const timer = setTimeout(() => setSaved(store() ? items : null), 220);
    const flush = () => {
      if (document.hidden) store();
    };
    window.addEventListener("pagehide", store);
    document.addEventListener("visibilitychange", flush);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pagehide", store);
      document.removeEventListener("visibilitychange", flush);
    };
  }, [draft, edited, items, saved]);

  let status = "";
  if (edited) {
    if (!saved) status = "Local save unavailable";
    else if (saved !== items) status = "Saving draft…";
    else status = items === initial ? "Draft restored" : "Draft saved locally";
  }
  return { items, setItems, initial, edited, status, discard: () => draft.update(null) };
}
