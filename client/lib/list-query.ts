export const buildStatuses = ["queued", "preparing", "building", "publishing", "ready", "failed", "canceled"];

export type ListKind = "projects" | "deployments";

export function listQuery(input: Record<string, string | string[] | undefined>, kind: ListKind) {
  const params = new URLSearchParams();
  const { q, page, status, sort, view, days, environment, layout } = input;
  if (typeof q === "string" && q.trim()) params.set("q", q.trim().slice(0, 120));
  if (typeof page === "string" && /^\d+$/.test(page) && +page > 1 && +page <= 100000) params.set("page", page);
  if (typeof status === "string" && buildStatuses.includes(status)) params.set("status", status);
  if (kind === "projects") {
    if (sort === "name") params.set("sort", sort);
    if (layout === "list") params.set("layout", layout);
  } else {
    if (view === "releases") return new URLSearchParams({ view, page: params.get("page") ?? "1" });
    if (typeof days === "string" && ["1", "7", "30"].includes(days)) params.set("days", days);
    if (environment === "production" || environment === "preview") params.set("environment", environment);
  }
  return params;
}

export function pageLink(path: string, query: string, page: number) {
  const params = new URLSearchParams(query);
  params.set("page", String(page));
  return `${path}?${params}`;
}
