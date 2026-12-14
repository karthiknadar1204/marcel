import { IconArrowLeft, IconBrandGithub } from "@tabler/icons-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { buttonVariants } from "@/components/ui/button";
import { getRepositoryAccess, requireWorkspaceUser } from "@/lib/session";
import { Workspace } from "../workspace";
import { ConnectGitHub, RepositoryPicker } from "./repository-picker";

export const metadata: Metadata = { title: "New project | Marcel" };

async function GitHubSource({ workspace }: { workspace: string }) {
  const path = `/${workspace}/import`;
  const access = await getRepositoryAccess();
  switch (access.status) {
    case "connect":
    case "reconnect":
      return <div className="workspace-panel repo-prompt"><span className="provider-symbol"><IconBrandGithub /></span><h2>Import Git repository</h2>
        <p>{access.status === "connect" ? "Connect your GitHub account to choose a repository." : "Reconnect your GitHub account to refresh repository access."}</p>
        <ConnectGitHub path={path} mode={access.status} />
      </div>;
    case "unconfigured":
      return <p className="repo-notice">GitHub access has not been configured for this Marcel instance.</p>;
    case "unavailable":
    case "rate_limited":
      return <div className="repo-prompt"><p>{access.status === "rate_limited" ? "GitHub’s request limit has been reached. Try again in a few minutes." : "Marcel couldn’t load your repositories from GitHub."}</p><a href={path} className={buttonVariants({ variant: "outline" })}>Try again</a></div>;
    case "ready":
      return <RepositoryPicker repositories={access.repositories} workspace={workspace} installURL={access.installURL} />;
  }
}

export default async function ImportProject({ params, searchParams }: PageProps<"/[workspaceSlug]/import">) {
  const user = await requireWorkspaceUser((await params).workspaceSlug, "/login?next=import");
  const { error } = await searchParams;

  return (
    <Workspace user={user}>
      <div className="repo-import">
        <Link className="guide-link" href={`/${user.workspaceSlug}`}><IconArrowLeft aria-hidden="true" /> Overview</Link>
        <h1>New project</h1>
        {error && <p role="alert" className="repo-notice">{error === "account_already_linked_to_different_user" ? "This GitHub account is already connected to another Marcel account." : "GitHub authorization didn’t finish. You can try again."}</p>}
        <Suspense fallback={<p role="status" className="workspace-panel repo-notice">Loading repositories…</p>}>
          <GitHubSource workspace={user.workspaceSlug} />
        </Suspense>
      </div>
    </Workspace>
  );
}
