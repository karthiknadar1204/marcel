import { IconBrandGithub } from "@tabler/icons-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { getRepositoryAccess } from "@/lib/api/github";
import { RepositoryPanel } from "@/components/github/github-account-menu";
import { ConnectGitHub, RepositoryPicker } from "@/components/github/repository-picker";

export async function GitHubSource({ workspace, account }: { workspace: string; account: string | undefined }) {
  const path = `/${workspace}/import`;
  const access = await getRepositoryAccess(account);
  switch (access.status) {
    case "connect":
      return <div className="workspace-panel repo-prompt"><span className="provider-symbol"><IconBrandGithub /></span><h2>Import Git repository</h2>
        <p>Grant read access on GitHub, then choose a repository here.</p>
        <ConnectGitHub path={path} mode="connect" />
      </div>;
    case "unconfigured":
      return <p className="workspace-panel repo-notice">GitHub access has not been configured for this Marcel instance.</p>;
    case "account_missing":
      return <div className="workspace-panel repo-prompt"><p>This GitHub account is no longer connected to your workspace.</p>
        <Link href={path} className={buttonVariants({ variant: "outline" })}>View connected accounts</Link></div>;
    case "reconnect":
    case "unavailable":
    case "rate_limited": {
      const retry = account ? `${path}?account=${encodeURIComponent(account)}` : path;
      const content = <div className="repo-prompt"><p>{access.status === "reconnect" ? "Reconnect this GitHub account to see its repositories." :
        access.status === "rate_limited" ? "GitHub’s request limit has been reached. Try again in a few minutes." : "Marcel couldn’t load your repositories from GitHub."}</p>
        {access.status === "reconnect" ? <ConnectGitHub path={retry} mode="reconnect" /> : <a href={retry} className={buttonVariants({ variant: "outline" })}>Try again</a>}
      </div>;
      return access.selection ? <RepositoryPanel path={path} selection={access.selection}>{content}</RepositoryPanel> : <section className="workspace-panel">{content}</section>;
    }
    case "ready":
      return <RepositoryPicker key={access.selection.activeId} selection={access.selection} initial={access} workspace={workspace} />;
  }
}
