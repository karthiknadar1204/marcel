import "server-only";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { backendOrigin } from "./backend";

import type { RepositoryAccess } from "../../shared/github";

export type WorkspaceUser = { name: string; email: string; workspaceSlug: string };
type Session = { user: WorkspaceUser };
type LoginPath = "/login" | "/login?next=import";

const workspaceSlugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*-[0-9]{4,}$/;

async function sessionRequest(path: "/api/auth/get-session" | "/api/auth/list-accounts" | "/api/github/repositories", query?: URLSearchParams) {
  const cookieStore = await cookies();
  const token = cookieStore.get("__Secure-marcel.session_token") ?? cookieStore.get("marcel.session_token");
  if (!token) return null;

  const url = new URL(path, backendOrigin);
  if (query) url.search = query.toString();
  return fetch(url, {
    headers: { cookie: `${token.name}=${encodeURIComponent(token.value)}` },
    cache: "no-store",
  });
}

export async function getSession(): Promise<Session | null> {
  const response = await sessionRequest("/api/auth/get-session");
  if (!response) return null;
  if (!response.ok) throw new Error("Unable to read the Marcel session");
  const session: Session | null = await response.json();
  if (session && !workspaceSlugPattern.test(session.user.workspaceSlug)) {
    throw new Error("Invalid workspace address in the Marcel session");
  }
  return session;
}

export async function requireUser(loginPath: LoginPath) {
  const session = await getSession();
  if (!session) redirect(loginPath);
  return session.user;
}

export async function requireWorkspaceUser(slug: string, loginPath: LoginPath) {
  if (!workspaceSlugPattern.test(slug)) notFound();
  const user = await requireUser(loginPath);
  if (slug !== user.workspaceSlug) notFound();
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

export async function getRepositoryAccess(account: string | undefined): Promise<RepositoryAccess> {
  const response = await sessionRequest("/api/github/repositories", account === undefined ? undefined : new URLSearchParams({ account })).catch(() => undefined);
  if (response === null || response?.status === 401) redirect("/login?next=import");
  if (response?.status === 404) return { status: "account_missing" };
  if (!response?.ok) return { status: "unavailable" };
  return response.json();
}
