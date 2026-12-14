import "server-only";
import { cookies } from "next/headers";
import { backendOrigin } from "./backend";

type Session = { user: { name: string; email: string } };

export async function getSession(): Promise<Session | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get("__Secure-marcel.session_token") ?? cookieStore.get("marcel.session_token");
  if (!token) return null;

  const response = await fetch(new URL("/api/auth/get-session", backendOrigin), {
    headers: { cookie: `${token.name}=${encodeURIComponent(token.value)}` },
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Unable to read the Marcel session");
  return response.json();
}
