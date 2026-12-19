import { exhibits } from "./city/exhibits";
import { domain, freeSlot } from "./weekly";
import { studioSchema, worldSchema, type Studio, type World } from "./types";

const picks = [
  [40, "Three.js", "https://threejs.org/", "Build 3D scenes that run in the browser.", "#3269cb",
    "Three.js contributors", ["3D", "WebGL", "JavaScript"]],
  [41, "Bun", "https://bun.sh/", "Run JavaScript, install packages and test an app with one toolkit.", "#b75b55",
    "Bun contributors", ["JavaScript", "TypeScript", "Runtime"]],
  [80, "Drizzle", "https://orm.drizzle.team/", "Define SQL tables and write queries in TypeScript.", "#417b48",
    "Drizzle team", ["Databases", "SQL", "TypeScript"]],
  [0, "Next.js", "https://nextjs.org/", "Build React applications with server rendering and file-based routing.", "#333645",
    "Vercel and contributors", ["React", "Web", "Framework"]],
  [42, "shadcn/ui", "https://ui.shadcn.com/", "Add accessible components to a project and edit their source directly.", "#7355ad",
    "shadcn and contributors", ["Design", "React", "Components"]],
  [60, "Hono", "https://hono.dev/", "Write web APIs that run on multiple JavaScript runtimes.", "#c65a34",
    "Hono contributors", ["API", "JavaScript", "Framework"]],
] as const;

export const showcase: Studio[] = picks.map(([slot, name, url, description, color, maker, tags]) => ({
  slot,
  name,
  url,
  description,
  color,
  guide: { maker, tags: [...tags] },
  category: "City pick",
  furniture: exhibits[name],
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

export function isPreviewSlug(slug: string) {
  return slug === "private-draft" || slug.startsWith("preview:");
}

export function isPreview(studio: Studio) {
  return isPreviewSlug(studio.slug);
}

export function personalDirectory(world: World | null, draft: Studio | null) {
  const studios = [...(world?.studios ?? [])];
  const published = new Set([...studios, ...(world?.mine ?? [])].map((s) => s.projectId));
  const occupied = new Set(studios.map((s) => s.slot));

  if (!world?.me?.projects.length) return directory(studios, draft);
  const reserved = new Set(directory(studios, draft).map(s => s.slot));
  for (const project of world.me.projects) {
    if (published.has(project.id)) continue;
    const slot = freeSlot(reserved, "saas") ?? freeSlot(occupied, "saas");
    if (slot === undefined) break;
    occupied.add(slot);
    reserved.add(slot);
    studios.push({
      name: project.name,
      url: project.url,
      projectId: project.id,
      description: "",
      slug: "preview:" + project.id,
      slot,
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
    const slot = freeSlot(occupied, draft.category, draft.slot);
    if (slot !== undefined) items.push({ ...draft, slot });
  }
  const used = new Set(items.map((s) => s.slot));
  const domains = new Set(items.map((s) => domain(s.url)));
  for (const pick of showcase) {
    if (domains.has(domain(pick.url)) || items.some((s) => s.slug === pick.slug)) continue;
    const slot = freeSlot(used, "creative", pick.slot);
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

async function readResponse(response: Response) {
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error ?? "Marcel couldn't reach the world. Please retry.");
  return data;
}

type Mutation = "POST" | "PATCH" | "DELETE";

export async function request(path: string, method: Mutation, body: unknown) {
  const response = await fetch("/api/world" + path, {
    method,
    signal: AbortSignal.timeout(12000),
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return readResponse(response);
}

export async function directoryData() {
  const load = (timeout: number) =>
    fetch("/api/world", { cache: "no-store", signal: AbortSignal.timeout(timeout) });
  let response = await load(4000).catch(() => null);
  if (!response || response.status >= 500) {
    await new Promise((resolve) => setTimeout(resolve, 500));
    response = await load(7500);
  }
  return worldSchema.parse(await readResponse(response));
}

export async function updateStudio(path: string, method: Mutation, body: unknown) {
  return studioSchema.parse((await request("/studios" + path, method, body)).studio);
}

export async function record(studio: Studio, visitor: string, kind: "visit" | "click" | "report") {
  if (isPick(studio) || isPreview(studio)) return;
  await request("/studios/" + encodeURIComponent(studio.slug) + "/event", "POST", { visitor, kind });
}
