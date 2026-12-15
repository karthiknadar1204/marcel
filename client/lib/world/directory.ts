import { lots } from "./layout";
import { studioSchema, worldSchema, type Studio, type World } from "./types";

const picks = [
  [0, "Three.js", "https://threejs.org/", "Explore creative 3D projects made for the web.", "#3269cb"],
  [1, "Bun", "https://bun.sh/", "An all-in-one toolkit for building JavaScript applications.", "#b75b55"],
  [2, "Drizzle", "https://orm.drizzle.team/", "A lightweight TypeScript ORM for SQL databases.", "#417b48"],
  [3, "Next.js", "https://nextjs.org/", "Build web applications with React.", "#333645"],
  [8, "shadcn/ui", "https://ui.shadcn.com/", "An open collection of accessible components.", "#7355ad"],
  [9, "Hono", "https://hono.dev/", "A small, fast web framework built on web standards.", "#c65a34"],
] as const;

export const showcase: Studio[] = picks.map(([slot, name, url, description, color]) => ({
  slot,
  name,
  url,
  description,
  color,
  category: "City pick",
  slug: "pick-" + new URL(url).hostname.split(".")[0],
  mine: false,
  hosted: false,
  verified: false,
  visits: 0,
  clicks: 0,
  projectId: null,
}));

export function isPick(s: Studio) {
  return showcase.some((p) => p.slug === s.slug && p.url === s.url && !s.mine);
}

export function isPreview(studio: Studio) {
  return studio.slug === "private-draft" || studio.slug.startsWith("preview:");
}

export function personalDirectory(world: World | null, draft: Studio | null) {
  const studios = [...(world?.studios ?? [])];
  const published = new Set(studios.map((s) => s.projectId));
  const occupied = new Set(studios.map((s) => s.slot));
  let slot = 0;
  for (const project of world?.me?.projects ?? []) {
    if (published.has(project.id)) continue;
    while (occupied.has(slot)) slot++;
    if (slot >= 100 * lots.length) break;
    studios.push({
      name: project.name,
      url: project.url,
      projectId: project.id,
      description: "",
      slug: "preview:" + project.id,
      slot: slot++,
      mine: true,
      color: "#14786b",
      verified: true,
      hosted: true,
      category: "Private preview",
      visits: 0,
      clicks: 0,
    });
  }
  return directory(studios, draft);
}

export function directory(studios: Studio[], draft: Studio | null) {
  const items = [...studios];
  if (draft) {
    const occupied = new Set(studios.map((s) => s.slot));
    let slot = occupied.has(draft.slot) ? 0 : draft.slot;
    while (occupied.has(slot)) slot++;
    if (slot < 100 * lots.length) items.push({ ...draft, slot });
  }
  const used = new Set(items.map((s) => s.slot));
  const domains = new Set(items.map((s) => new URL(s.url).hostname));
  for (const pick of showcase) {
    if (domains.has(new URL(pick.url).hostname) || items.some((s) => s.slug === pick.slug)) continue;
    const slot = used.has(pick.slot) ? lots.find((l) => !used.has(l.slot))?.slot : pick.slot;
    if (slot === undefined) break;
    used.add(slot);
    items.push({ ...pick, slot });
  }
  return items;
}

export function cleanUrl(raw: string) {
  const url = URL.parse(/^\w+:\/\//.test(raw.trim()) ? raw.trim() : "https://" + raw.trim());
  if (
    !url ||
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.port ||
    !url.hostname.includes(".") ||
    /^[\d.]+$/.test(url.hostname)
  ) {
    throw new Error("Enter a public HTTPS website address.");
  }
  return url.origin + url.pathname.replace(/\/+$/, "");
}

export async function request(path: string, method: string, body?: unknown) {
  const response = await fetch("/api/world" + path, {
    method,
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
    ...(body !== undefined && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error ?? "Marcel couldn't reach the world. Please retry.");
  return data;
}

export async function directoryData() {
  return worldSchema.parse(await request("", "GET"));
}

export async function updateStudio(path: string, method: string, body: unknown) {
  return studioSchema.parse((await request("/studios" + path, method, body)).studio);
}

export async function record(studio: Studio, visitor: string, kind: "visit" | "click" | "report") {
  if (isPick(studio) || isPreview(studio)) return;
  await request("/studios/" + encodeURIComponent(studio.slug) + "/event", "POST", { visitor, kind });
}
