import { notFound } from "next/navigation";

export const permissions = {
  "projects:read": "Read project details",
  "deployments:read": "Inspect deployment and release history",
  "deployments:preview": "Deploy and cancel previews",
  "deployments:production": "Deploy, cancel, promote and roll back production",
  "environment:read": "List environment variable names",
  "environment:write": "Change variables in authorized environments",
  "domains:read": "Read domain settings",
  "domains:write": "Connect, redirect and remove domains",
  "logs:read": "Read build logs, runtime logs and traces",
  "observability:read": "Read runtime and CDN metrics",
  "analytics:read": "Read traffic analytics",
  "analytics:write": "Set up analytics in authorized environments",
  "revenue:read": "Read revenue and payment metrics",
};
export type Permission = keyof typeof permissions;

type Parameter = string | string[] | undefined;

export function devicePaths(project: Parameter, selection: Parameter) {
  if (project === undefined && selection === undefined) return { device: "/device", login: "/login?next=device" };
  if (typeof project !== "string" || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(project)) notFound();
  const query = new URLSearchParams({ project });
  if (selection !== undefined && typeof selection !== "string") notFound();
  const scopes = selection?.split(",");
  if (scopes && (!scopes.every((s): s is Permission => Object.hasOwn(permissions, s)) || new Set(scopes).size !== scopes.length)) notFound();
  if (scopes) query.set("scopes", scopes.join(","));
  return { device: "/device?" + query, login: "/login?next=device&" + query, projectId: project, scopes };
}
