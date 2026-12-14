import { IconArrowLeft, IconBrandGithub } from "@tabler/icons-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { buttonVariants } from "@/components/ui/button";
import { getRepositoryAccess, requireWorkspaceUser } from "@/lib/session";
import { Workspace } from "../workspace";
import { ProjectSetupSkeleton, RepositoryPickerSkeleton } from "../workspace-skeletons";
import { RepositoryPanel } from "./github-account-menu";
import { ConnectGitHub, RepositoryPicker } from "./repository-picker";

export const metadata: Metadata = { title: "New project | Marcel" };

async function GitHubSource({ workspace, account }: { workspace: string; account: string | undefined }) {
  const path = `/${workspace}/import`;
  const access = await getRepositoryAccess(account);
  switch (access.status) {
    case "connect":
      return <div className="workspace-panel repo-prompt"><span className="provider-symbol"><IconBrandGithub /></span><h2>Import Git repository</h2>
        <p>Connect your GitHub account to choose a repository.</p><ConnectGitHub path={path} mode="connect" />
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
      return <RepositoryPicker key={access.selection.activeId} selection={access.selection} repositories={access.repositories} workspace={workspace} installURL={access.installURL} />;
  }
}

export default async function ImportProject({ params, searchParams }: PageProps<"/[workspaceSlug]/import">) {
  const user = await requireWorkspaceUser((await params).workspaceSlug, "/login?next=import");
  const { error, account, repository } = await searchParams;
  const requestedAccount = typeof account === "string" ? account : undefined;

  return (
    <Workspace user={user}>
      <div className="repo-import">
        <Link className="guide-link" href={`/${user.workspaceSlug}`}><IconArrowLeft aria-hidden="true" /> Overview</Link>
        <h1>New project</h1>
        {error && <p role="alert" className="repo-notice">{error === "account_already_linked_to_different_user" ? "This GitHub account is already connected to another Marcel account." : "GitHub authorization didn’t finish. You can try again."}</p>}
        <Suspense key={requestedAccount ?? "default"} fallback={repository ? <ProjectSetupSkeleton /> : <RepositoryPickerSkeleton />}>
          <GitHubSource workspace={user.workspaceSlug} account={requestedAccount} />
        </Suspense>
      </div>
    </Workspace>
  );
}
