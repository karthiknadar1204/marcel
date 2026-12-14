import "server-only";
import { cookies } from "next/headers";
import { backendOrigin } from "./backend";

type Session = { user: { name: string; email: string } };

async function authRequest(endpoint: "get-session" | "list-accounts") {
  const cookieStore = await cookies();
  const token = cookieStore.get("__Secure-marcel.session_token") ?? cookieStore.get("marcel.session_token");
  if (!token) return null;

  return fetch(new URL(`/api/auth/${endpoint}`, backendOrigin), {
    headers: { cookie: `${token.name}=${encodeURIComponent(token.value)}` },
    cache: "no-store",
  });
}

export async function getSession(): Promise<Session | null> {
  const response = await authRequest("get-session");
  if (!response) return null;
  if (!response.ok) throw new Error("Unable to read the Marcel session");
  return response.json();
}

export async function getLinkedProviders(): Promise<string[] | null> {
  try {
    const response = await authRequest("list-accounts");
    if (!response?.ok) return null;
    const accounts: { providerId: string }[] = await response.json();
    return accounts.map(account => account.providerId);
  } catch {
    return null;
  }
}
