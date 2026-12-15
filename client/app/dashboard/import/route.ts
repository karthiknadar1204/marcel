import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getGitHubInstallation } from "@/lib/api/github";
import { requireUser, sessionUnavailableResponse } from "@/lib/api/session";

const accountCookie = "marcel.github-import";
const cookiePath = "/dashboard/import";

export async function GET(request: Request) {
  const user = await requireUser("/login?next=import");
  if (!user) return sessionUnavailableResponse();
  const picker = `/${user.workspaceSlug}/import`;
  const { searchParams, protocol } = new URL(request.url);
  const action = searchParams.get("github");
  const store = await cookies();
  if (searchParams.has("setup_action") || searchParams.has("installation_id")) {
    const saved = store.get(accountCookie)?.value;
    store.delete({ name: accountCookie, path: cookiePath });
    const [workspace, account] = saved?.split(":") ?? [];
    if (workspace === user.workspaceSlug && account && /^\d+$/.test(account)) redirect(`${picker}?account=${account}`);
    redirect(picker);
  }

  if (action !== "connected" && action !== "manage") redirect(picker);
  const account = action === "manage" ? searchParams.get("account") ?? "" : undefined;
  const setup = await getGitHubInstallation(account);
  if (!setup) redirect(`${picker}?error=github_access`);
  if (action === "connected" && setup.installed) redirect(`${picker}?account=${setup.accountId}`);

  store.set(accountCookie, `${user.workspaceSlug}:${setup.accountId}`, {
    path: cookiePath, httpOnly: true, secure: protocol === "https:", sameSite: "lax", maxAge: 900,
  });
  redirect(setup.url);
}
