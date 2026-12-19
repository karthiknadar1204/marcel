import { isPreview } from "./directory";
import { areaForSlot, categoryName, domain } from "./weekly";
import type { Studio } from "./types";

export const filters = ["All", "Newest", "Top voted", "Looking for help", "Saved"] as const;
export type Filter = (typeof filters)[number];

export function explore(studios: Studio[], query: string, filter: Filter, area: string, saved: string[]) {
  const terms = query.toLowerCase().trim().split(/\s+/);
  const matches = studios.filter(s => {
    if (isPreview(s) || s.status === "past" || s.status === "queued") return false;
    const neighbourhood = areaForSlot(s.slot);
    if (area && neighbourhood?.id !== area) return false;
    if (filter === "Saved" && !saved.includes(s.slug)) return false;
    if (filter === "Looking for help" && !s.guide?.lookingFor) return false;
    const content = [s.name, domain(s.url), s.description, categoryName(s.category), neighbourhood?.name,
      s.guide?.maker, s.guide?.canHelp, s.guide?.lookingFor, s.guide?.update, ...s.guide?.tags ?? []].join(" ").toLowerCase();
    return terms.every(term => content.includes(term));
  });
  if (filter === "Newest") matches.sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""));
  if (filter === "Top voted") matches.sort((a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity));
  return matches;
}
