import "server-only";
import { cookies } from "next/headers";
import { backendOrigin } from "@/lib/backend";

type SessionPath = "/api/auth/get-session" | "/api/auth/list-accounts" | "/api/github/repositories" | "/api/github/installation" | "/api/projects" | `/api/projects/${string}`;

export async function sessionRequest(path: SessionPath, query?: URLSearchParams, mutation?: { method: string; body?: string }, signal?: AbortSignal) {
  const cookieStore = await cookies();
  const token = cookieStore.get("__Secure-marcel.session_token") ?? cookieStore.get("marcel.session_token");
  if (!token) return null;

  const url = new URL(path, backendOrigin);
  if (query) url.search = query.toString();
  return fetch(url, {
    ...mutation,
    signal: path === "/api/auth/get-session" ? AbortSignal.timeout(8000) : signal,
    headers: {
      cookie: `${token.name}=${encodeURIComponent(token.value)}`,
      ...(mutation && { "Content-Type": "application/json" }),
    },
    cache: "no-store",
  });
}
