import { IconArrowLeft, IconBrandGithub } from "@tabler/icons-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { buttonVariants } from "@/components/ui/button";
import { getRepositoryAccess, requireWorkspaceUser } from "@/lib/session";
import { Workspace } from "../workspace";
import { ConnectGitHub, RepositoryPicker } from "./repository-picker";

export const metadata: Metadata = { title: "Import a repository | Marcel" };

async function GitHubSource({ path }: { path: string }) {
  const access = await getRepositoryAccess();
  switch (access.status) {
    case "connect":
    case "reconnect":
      return <div className="repo-prompt">
        <p>{access.status === "connect" ? "Connect your GitHub account to choose a repository." : "Reconnect your GitHub account to refresh repository access."}</p>
        <ConnectGitHub path={path} reconnect={access.status === "reconnect"} />
      </div>;
    case "unconfigured":
      return <p className="repo-notice">GitHub access has not been configured for this Marcel instance.</p>;
    case "unavailable":
    case "rate_limited":
      return <div className="repo-prompt"><p>{access.status === "rate_limited" ? "GitHub’s request limit has been reached. Try again in a few minutes." : "Marcel couldn’t load your repositories from GitHub."}</p><a href={path} className={buttonVariants({ variant: "outline" })}>Try again</a></div>;
    case "ready":
      return <RepositoryPicker repositories={access.repositories} path={path} installURL={access.installURL} />;
  }
}

export default async function ImportProject({ params, searchParams }: PageProps<"/[workspaceSlug]/import">) {
  const user = await requireWorkspaceUser((await params).workspaceSlug, "/login?next=import");
  const { error } = await searchParams;
  const path = `/${user.workspaceSlug}/import`;
  return (
    <Workspace user={user}>
      <div className="repo-import">
        <Link className="guide-link" href={`/${user.workspaceSlug}`}><IconArrowLeft aria-hidden="true" /> Overview</Link>
        <h1>Import a Git repository</h1>
        <section className="workspace-panel repo-panel" aria-label="GitHub repository selection">
          <header><span className="provider-symbol"><IconBrandGithub aria-hidden="true" /></span><h2>GitHub</h2></header>
          {error && <p role="alert" className="repo-notice">{error === "account_already_linked_to_different_user" ? "This GitHub account is already connected to another Marcel account." : "GitHub authorization didn’t finish. You can try again."}</p>}
          <Suspense fallback={<p role="status" className="repo-notice">Loading repository access…</p>}>
            <GitHubSource path={path} />
          </Suspense>
        </section>
      </div>
    </Workspace>
  );
}
