import "server-only";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { backendOrigin } from "./backend";

import type { Deployment, DeploymentRequest, ProductionAction, Project, ProjectHistory, ProjectList } from "./projects";
import type { RepositoryAccess } from "@/lib/github-types";

export type WorkspaceUser = { name: string; email: string; workspaceSlug: string };
type Session = { user: WorkspaceUser };
type LoginPath = "/login" | "/login?next=import";

const workspaceSlugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*-[0-9]{4,}$/;

type SessionPath = "/api/auth/get-session" | "/api/auth/list-accounts" | "/api/github/repositories" | "/api/github/installation" | "/api/projects" | `/api/projects/${string}`;

async function sessionRequest(path: SessionPath, query?: URLSearchParams, mutation?: { method: string; body?: string }) {
  const cookieStore = await cookies();
  const token = cookieStore.get("__Secure-marcel.session_token") ?? cookieStore.get("marcel.session_token");
  if (!token) return null;

  const url = new URL(path, backendOrigin);
  if (query) url.search = query.toString();
  return fetch(url, {
    ...mutation,
    signal: path === "/api/auth/get-session" ? AbortSignal.timeout(8000) : undefined,
    headers: {
      cookie: `${token.name}=${encodeURIComponent(token.value)}`,
      ...(mutation && { "Content-Type": "application/json" }),
    },
    cache: "no-store",
  });
}

export async function getSession(): Promise<Session | null | "unavailable"> {
  const response = await sessionRequest("/api/auth/get-session").catch(() => undefined);
  if (response === null || response?.status === 401) return null;
  if (!response?.ok) return "unavailable";
  const session: Session | null | undefined = await response.json().catch(() => undefined);
  if (session === null) return null;
  if (!session?.user || !workspaceSlugPattern.test(session.user.workspaceSlug)) return "unavailable";
  return session;
}

export const sessionError = "Marcel couldn’t check your session. Try again in a moment.";

export function sessionUnavailableResponse() {
  return new Response(sessionError, { status: 503, headers: { "Cache-Control": "no-store", "Retry-After": "5" } });
}

export async function requireUser(loginPath: LoginPath) {
  const session = await getSession();
  if (session === null) redirect(loginPath);
  if (session === "unavailable") return null;
  return session.user;
}

export async function requireWorkspaceUser(slug: string, loginPath: LoginPath) {
  if (!workspaceSlugPattern.test(slug)) notFound();
  const user = await requireUser(loginPath);
  if (user && slug !== user.workspaceSlug) notFound();
  return user;
}

export async function getLinkedProviders(): Promise<string[] | null> {
  try {
    const response = await sessionRequest("/api/auth/list-accounts");
    if (!response?.ok) return null;
    const accounts: { providerId: string }[] = await response.json();
    return accounts.map(account => account.providerId);
  } catch {
    return null;
  }
}

async function githubRequest(path: "/api/github/repositories" | "/api/github/installation", account: string | undefined) {
  const response = await sessionRequest(path, account === undefined ? undefined : new URLSearchParams({ account })).catch(() => undefined);
  if (response === null || response?.status === 401) redirect("/login?next=import");
  return response;
}

export async function getGitHubInstallation(account: string | undefined) {
  const response = await githubRequest("/api/github/installation", account);
  if (!response?.ok) return null;
  const { accountId, slug, installed } = await response.json();
  if (typeof accountId !== "string" || !/^\d+$/.test(accountId) ||
      typeof slug !== "string" || !/^[a-z0-9-]+$/.test(slug) || typeof installed !== "boolean") return null;
  return { accountId, installed, url: `https://github.com/apps/${slug}/installations/new` };
}

export async function getRepositoryAccess(account: string | undefined): Promise<RepositoryAccess> {
  const response = await githubRequest("/api/github/repositories", account);
  if (response?.status === 404) return { status: "account_missing" };
  if (!response?.ok) return { status: "unavailable" };
  return response.json();
}

function validId(id: string) {
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)) notFound();
  return id;
}

function projectPath(id: string): `/api/projects/${string}` {
  return `/api/projects/${validId(id)}`;
}

export const getProjects = cache(async (page: number): Promise<ProjectList | null> => {
  const response = await sessionRequest("/api/projects", new URLSearchParams({ page: String(page) })).catch(() => undefined);
  if (response === null || response?.status === 401) redirect("/login");
  if (!response?.ok) return null;
  return response.json();
});

async function projectResource<T>(path: `/api/projects/${string}`, query?: URLSearchParams): Promise<T | null> {
  const response = await sessionRequest(path, query).catch(() => undefined);
  if (response === null || response?.status === 401) redirect("/login");
  if (response?.status === 404) notFound();
  if (!response?.ok) return null;
  return response.json();
}

export function getProject(id: string) {
  return projectResource<Project>(projectPath(id));
}

export function getHistory(id: string, view: ProjectHistory["view"], page: number) {
  return projectResource<ProjectHistory>(`${projectPath(id)}/history`, new URLSearchParams({ view, page: String(page) }));
}

export function changeRelease(id: string, input: ProductionAction) {
  return sessionRequest(`${projectPath(id)}/production`, undefined, {
    method: "POST", body: JSON.stringify(input),
  }).catch(() => undefined);
}

export function getDeployment(projectId: string, deploymentId: string) {
  return projectResource<Deployment>(`${projectPath(projectId)}/deployments/${validId(deploymentId)}`);
}

export function createDeployment(id: string, input: DeploymentRequest) {
  return sessionRequest(`${projectPath(id)}/deployments`, undefined, {
    method: "POST", body: JSON.stringify(input),
  }).catch(() => undefined);
}

export function mutateProject(id: string | null, method: "POST" | "PUT" | "DELETE", body?: string) {
  const path = id === null ? "/api/projects" : projectPath(id);
  return sessionRequest(path, undefined, { method, body }).catch(() => undefined);
}
