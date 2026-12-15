import "server-only";
import { redirect } from "next/navigation";
import type { RepositoryAccess } from "@/types/github";
import { sessionRequest } from "./request";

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
