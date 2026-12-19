import { isPreview } from "./directory";
import { areaForSlot, categoryName, domain } from "./weekly";
import type { Studio } from "./types";

export const filters = ["All", "Newest", "Top voted", "Looking for help", "Saved"] as const;
export type Filter = (typeof filters)[number];

export function guideAnswers(studio: Studio) {
  const { guide } = studio;
  const answers = [];
  if (studio.description) answers.push({ question: "What is this project?", answer: studio.description });
  if (guide?.maker) answers.push({ question: "Who built it?", answer: guide.maker });
  if (guide?.update) answers.push({ question: "What’s new?", answer: guide.update });
  if (guide?.lookingFor) answers.push({ question: "What do they need?", answer: guide.lookingFor });
  if (guide?.canHelp) answers.push({ question: "What can they help with?", answer: guide.canHelp });
  const note = studio.furniture?.find(item => item.note)?.note;
  if (note) answers.push({ question: "What’s inside?", answer: note });
  if (!answers.length) answers.push({ question: "Where is the project?", answer: domain(studio.url) });
  return answers;
}

export function matchProjects(query: string, area: string) {
  const terms = query.toLowerCase().trim().replace(/\b(?:studio|plot)\s+(?=#?\d+\b)/g, "")
    .replace(/#\s+(?=\d+\b)/g, "#").split(/\s+/).filter(Boolean);
  const plots = terms.filter(term => /^#?\d+$/.test(term)).map(term => Number(term.replace("#", "")));
  const words = terms.filter(term => !/^#?\d+$/.test(term));
  return (s: Studio) => {
    const inactive = s.status === "past" || s.status === "queued";
    const neighbourhood = inactive ? undefined : areaForSlot(s.slot);
    if (area && neighbourhood?.id !== area) return false;
    if (plots.some(plot => inactive || plot !== s.slot + 1)) return false;
    if (!words.length) return true;
    const content = [s.name, domain(s.url), s.description, categoryName(s.category), neighbourhood?.name,
      s.guide?.maker, s.guide?.canHelp, s.guide?.lookingFor, s.guide?.update, ...s.guide?.tags ?? []].join(" ").toLowerCase();
    return words.every(term => content.includes(term));
  };
}

export function explore(studios: Studio[], query: string, filter: Filter, area: string, saved: string[]) {
  const matchesQuery = matchProjects(query, area);
  const matches = studios.filter(s => {
    if (isPreview(s) || s.status === "past" || s.status === "queued") return false;
    if (filter === "Saved" && !saved.includes(s.slug)) return false;
    if (filter === "Looking for help" && !s.guide?.lookingFor) return false;
    return matchesQuery(s);
  });
  if (filter === "Newest") matches.sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""));
  if (filter === "Top voted") matches.sort((a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity));
  return matches;
}
