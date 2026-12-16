import { IconArrowUpRight, IconBrandGithub, IconChevronRight, IconCirclePlus, IconGitBranch, IconGitCommit, IconListDetails } from "@tabler/icons-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Card } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import type { Project } from "@/types/projects";
import { DomainLink } from "./domain-link";
import { DeploymentTime } from "./deployment-summary";
import { ReleaseAction } from "./release-action";
import { PendingBuild } from "./build-progress";
import { DeployProject } from "./deploy-project";
import { OverviewMenu, Visit } from "./overview-actions";

export function SitePreview({ url }: { url: string }) {
  return <a className="site-preview" href={url} target="_blank" rel="noreferrer" aria-label="Visit deployment">
    <div className="absolute inset-0 grid content-center gap-4 bg-[#101010] p-6" aria-hidden="true">
      <Skeleton className="h-3 w-1/3" /><Skeleton className="h-7 w-2/3" /><Skeleton className="h-16 w-full" />
    </div>
    <iframe title="Site preview" src={url} loading="lazy" sandbox="" referrerPolicy="no-referrer" tabIndex={-1} aria-hidden="true" />
    <span><IconArrowUpRight /> Visit site</span>
  </a>;
}

function DeploymentSettings({ project, path }: { project: Project; path: string }) {
  const { source, buildSettings } = project;
  const settings = [
    ["Framework", source?.framework ?? "Not detected"],
    ["Root directory", project.root],
    ["Build command", buildSettings?.build ?? source?.buildCommand ?? "Automatic"],
    ["Output directory", buildSettings?.output ?? source?.outputDirectory ?? "Automatic"],
  ];
  return <Collapsible className="border-t border-[var(--ws-rule)]">
    <CollapsibleTrigger className="group flex w-full items-center gap-2 px-4 py-3.5 text-sm font-medium hover:bg-white/5">
      <IconChevronRight className="size-4 text-muted-foreground group-aria-expanded:rotate-90" />Deployment settings
    </CollapsibleTrigger>
    <CollapsibleContent className="px-5 pb-4">
      <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {settings.map(([key, value]) => <div key={key} className="min-w-0">
          <dt className="text-xs text-muted-foreground">{key}</dt>
          <dd className="mt-1 text-sm wrap-anywhere">{value}</dd>
        </div>)}
      </dl>
      <Link className="mt-4 inline-flex items-center gap-1 text-sm text-blue-400 hover:underline" href={path + "/settings"}>
        Project settings <IconChevronRight size={14} />
      </Link>
    </CollapsibleContent>
  </Collapsible>;
}

function FirstDeployment({ project, path }: { project: Project; path: string }) {
  const latest = project.deployments[0];
  const pending = project.production.pendingId;
  if (!latest) return <div className="empty-production"><h3>No deployments yet</h3>
    <p>{project.source ? "Choose Create deployment in the actions menu to start a build." : "Choose a commit in project settings."}</p></div>;
  const failed = latest.status === "failed" || latest.status === "canceled";
  return <div className="empty-production">
    <h3>{pending ? "Preparing production" : failed ? "Deployment " + latest.status : "Deployment in progress"}</h3>
    <p><Link className="underline underline-offset-4" href={path + "/deployments/" + (pending ?? latest.id)}>View build logs</Link></p>
  </div>;
}

export function ProductionPanel({ workspace, project }: { workspace: string; project: Project }) {
  const { id, production, repository, source, fallback, rollback } = project;
  const { current, autoAssign, pendingId, generatedUrl } = production;
  const path = `/${workspace}/projects/${id}`;
  const release = current ?? fallback;
  const url = current ? production.url : fallback?.previewUrl;
  const domains = current ? [...new Set([production.url, generatedUrl])] : [];
  const addresses = [...new Set([...domains, ...(release?.previewUrl ? [release.previewUrl] : [])])];
  const action = { workspace, projectId: id, production };
  const title = current || !fallback ? "Production deployment" : fallback.environment === "preview" ? "Latest preview" : "Staged deployment";
  return <Card className="workspace-panel release-panel overview-release gap-0 py-0 ring-0">
    <header>
      <h1>{title}</h1>
      <div className="release-buttons">
        <a href={`https://github.com/${repository}`} aria-label="GitHub repository" title={repository}
          className={buttonVariants({ variant: "outline", size: "icon" })} target="_blank" rel="noreferrer"><IconBrandGithub /></a>
        {rollback && <ReleaseAction {...action} key={production.revision} target={rollback} action="rollback" rebuild={false} label="Instant rollback" />}
        {fallback && !pendingId && <ReleaseAction {...action} target={fallback} label="Promote" action="promote" rebuild={fallback.environment === "preview"} />}
        {url && <Visit url={url} urls={addresses} />}
        <OverviewMenu path={path} branch={source?.branch} sha={source?.sha}>
          {source && <DeployProject key={project.updatedAt} workspace={workspace} id={id}
            autoAssign={autoAssign} commitSha={source.sha} projectUpdatedAt={project.updatedAt} />}
        </OverviewMenu>
      </div>
    </header>
    {release && url ? <div className="release-body">
      <SitePreview url={url} />
      <div className="release-info">
        <dl><dt>Deployment</dt><dd>
          <Link className="truncate underline underline-offset-4" href={path + "/deployments/" + release.id} title="Deployment details">
            {new URL(release.previewUrl ?? url).host}
          </Link>
        </dd></dl>
        <dl>
          <dt className="flex items-center gap-1.5">Domains
            <Link href={path + "/domains"} aria-label="Manage domains" className="rounded-full hover:bg-white/15"><IconCirclePlus /></Link>
          </dt>
          <dd className="flex-wrap">{domains.length ? domains.map(domain => <DomainLink url={domain} key={domain} />) :
            <span className="text-muted-foreground">No production domain yet</span>}</dd>
        </dl>
        <div className="release-stats">
          <dl><dt>Status</dt><dd><span className="production-live">Ready</span></dd></dl>
          <dl className="min-w-0"><dt>Created</dt><dd className="flex-wrap"><DeploymentTime createdAt={release.createdAt} />
            {release.commitAuthor && <span className="truncate">by {release.commitAuthor}</span>}</dd></dl>
        </div>
        <dl>
          <dt>Source</dt>
          <dd><IconGitBranch /><code className="truncate" title={release.branch}>{release.branch}</code></dd>
          <dd><IconGitCommit /><a className="source-commit" title={release.commitMessage}
            href={`https://github.com/${repository}/commit/${release.commitSha}`} target="_blank" rel="noreferrer">
            <code>{release.commitSha.slice(0, 7)}</code> {release.commitMessage}</a></dd>
        </dl>
      </div>
    </div> : <FirstDeployment project={project} path={path} />}
    <DeploymentSettings project={project} path={path} />
    <footer className="production-controls" key={production.revision}>
      {!autoAssign ? <><span>Automatic production updates are paused.</span><ReleaseAction {...action} action="resume" /></> :
        !pendingId && <span className="wrap-anywhere">{fallback ? "Promote this build to serve it in production." : project.automaticBuilds
          ? <>Push to <code>{project.branch}</code> to update production.</> : "Automatic Git deployments are unavailable for this repository."}</span>}
      {pendingId && <Link className="production-pending" href={path + "/deployments/" + pendingId}>
        <PendingBuild key={pendingId} projectId={id} deploymentId={pendingId} />
      </Link>}
      <Link className={buttonVariants({ variant: "outline", className: "ml-auto text-foreground" })} href={path + "/deployments"}>
        <IconListDetails />Deployments
      </Link>
    </footer>
  </Card>;
}
