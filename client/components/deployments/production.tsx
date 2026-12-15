import { IconArrowUpRight, IconBrandGithub, IconGitBranch, IconGitCommit, IconHistory } from "@tabler/icons-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import type { Project } from "@/types/projects";
import { DomainLink } from "./domain-link";
import { DeploymentTime } from "./deployment-summary";
import { ReleaseAction } from "./release-action";
import { PendingBuild } from "./build-progress";

export function SitePreview({ url }: { url: string }) {
  return <a className="site-preview" href={url} target="_blank" rel="noreferrer" aria-label="Visit deployment">
    <iframe title="Site preview" src={url} loading="lazy" sandbox="" referrerPolicy="no-referrer" tabIndex={-1} aria-hidden="true" />
    <span><IconArrowUpRight /> Visit site</span>
  </a>;
}

export function ProductionPanel({ workspace, project }: { workspace: string; project: Project }) {
  const { production, repository } = project;
  const { current, autoAssign, pendingId, url } = production;
  const path = `/${workspace}/projects/${project.id}/deployments`;
  return <section aria-label="Production" className="workspace-panel release-panel">
    <header>
      <h2>Production deployment</h2>
      <div className="release-buttons">
        <a href={`https://github.com/${repository}`} aria-label="GitHub repository" title={repository}
          className={buttonVariants({ variant: "outline", size: "icon" })} target="_blank" rel="noreferrer"><IconBrandGithub /></a>
        <Link className={buttonVariants({ variant: "outline" })} href={path + "?view=releases"}><IconHistory />History</Link>
        {current && <a href={url} className={buttonVariants()} target="_blank" rel="noreferrer">Visit <IconArrowUpRight /></a>}
      </div>
    </header>
    {current ? <div className="release-body">
      <SitePreview url={url} />
      <div className="release-info">
        <dl><dt>Domain</dt><dd><DomainLink url={url} /></dd></dl>
        <div className="release-stats">
          <dl><dt>Status</dt><dd><span className="production-live">Live</span></dd></dl>
          <dl><dt>Created</dt><dd><DeploymentTime createdAt={current.createdAt} /></dd></dl>
          <dl><dt>Deployment</dt><dd><Link href={path + "/" + current.id}><code>{current.id.slice(0, 8)}</code></Link></dd></dl>
        </div>
        <dl>
          <dt>Source</dt>
          <dd><IconGitBranch />{current.branch}</dd>
          <dd><IconGitCommit /><a className="source-commit" title={current.commitMessage}
            href={`https://github.com/${repository}/commit/${current.commitSha}`} target="_blank" rel="noreferrer">
            <code>{current.commitSha.slice(0, 7)}</code> {current.commitMessage}</a></dd>
        </dl>
      </div>
    </div> : <div className="empty-production"><h3>No production deployment</h3>
      <p>{pendingId ? "Waiting for the first production build." : "Deploy to production or promote a ready preview to go live."}</p>
    </div>}
    <footer className="production-controls" key={production.revision}>
      <span>{autoAssign ? "Automatic updates on" : "Automatic updates paused"}</span>
      {pendingId && <Link className="production-pending" href={path + "/" + pendingId}>
        <PendingBuild key={pendingId} projectId={project.id} deploymentId={pendingId} />
      </Link>}
      {!autoAssign && <ReleaseAction workspace={workspace} projectId={project.id} production={production} action="resume" />}
      <Link className="production-history" href={path}>Deployments <IconArrowUpRight /></Link>
    </footer>
  </section>;
}
