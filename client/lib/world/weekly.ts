import { neighbourhoods, plotsPerNeighbourhood } from "./layout";
import type { Archive, Studio, Winner } from "./types";

export const categoryLabels = {
  saas: "SaaS & productivity",
  ai: "AI projects",
  creative: "Design & portfolios",
  games: "Games",
  opensource: "Open source & tools",
} as const;
export type Category = keyof typeof categoryLabels;
export const categories = neighbourhoods.map((n) => n.id);
export const plotsPerArea = plotsPerNeighbourhood;
export function areaForSlot(slot: number) {
  return neighbourhoods[Math.floor(slot / plotsPerArea)];
}
export const capacity = categories.length * plotsPerArea;

export function categoryName(category: string) {
  return Object.hasOwn(categoryLabels, category) ? categoryLabels[category as Category] : category;
}

export function domain(address: string) {
  return new URL(address).hostname.replace(/\.$/, "").replace(/^www\./, "");
}

export function standings(studios: Studio[]) {
  return studios
    .filter((s) => s.status === "active")
    .sort((a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity) || a.slot - b.slot);
}

export function hallWinners(history: Archive[]): Winner[] {
  return history.flatMap(({ startsAt, standings }) => {
    const first = standings.find((s) => s.rank === 1);
    return first?.votes ? [{ ...first, week: startsAt }] : [];
  });
}

const dateFormat = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone: "UTC" });
export function weekLabel(start: string) {
  const first = new Date(start);
  const end = new Date(first.getTime() + 6 * 86400000);
  if (first.getUTCFullYear() !== end.getUTCFullYear()) {
    return new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" }).formatRange(first, end);
  }
  return dateFormat.formatRange(first, end) + ", " + end.getUTCFullYear();
}

export function freeSlot(used: Set<number>, category: string, preferred?: number) {
  if (preferred !== undefined && preferred >= 0 && preferred < capacity && !used.has(preferred)) return preferred;
  const start = Math.max(categories.indexOf(category as Category), 0) * plotsPerArea;
  for (let n = 0; n < capacity; n++) {
    const slot = (start + n) % capacity;
    if (!used.has(slot)) return slot;
  }
}
