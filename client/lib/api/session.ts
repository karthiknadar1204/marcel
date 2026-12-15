import "server-only";
import { notFound, redirect } from "next/navigation";
import { sessionRequest } from "./request";

export type WorkspaceUser = { name: string; email: string; workspaceSlug: string };
type Session = { user: WorkspaceUser };
type LoginPath = "/login" | "/login?next=import";

const workspaceSlugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*-[0-9]{4,}$/;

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
