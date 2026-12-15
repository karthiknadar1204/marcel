import { IconArrowLeft, IconArrowUpRight, IconChevronRight, IconGitBranch, IconGitCommit, IconSettings } from "@tabler/icons-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { targetLabels } from "@/types/projects";
import { getDeployment } from "@/lib/api/projects";
import { DeploymentStatus, DeploymentTime, duration } from "@/components/deployments/deployment-summary";
import { Redeploy } from "@/components/deployments/redeploy";
import { CancelBuild } from "@/components/deployments/cancel-build";
import { BuildLogs } from "@/components/deployments/build-progress";
import { ReleaseAction } from "@/components/deployments/release-action";
import { DomainLink } from "@/components/deployments/domain-link";
import { SitePreview } from "@/components/deployments/production";

type DetailsProps = { path: string; workspace: string; projectId: string; deploymentId: string };

export async function DeploymentDetails({ path, workspace, projectId, deploymentId }: DetailsProps) {
  const deployment = await getDeployment(projectId, deploymentId);
  if (!deployment) return <p role="alert" className="repo-notice">Couldn’t load this deployment. <a href={`${path}/deployments/${deploymentId}`}>Try again</a></p>;
  const { repository, commitSha, branch, status, environment, previewUrl, buildStartedAt, buildFinishedAt, production } = deployment;
  const active = ["queued", "preparing", "building", "publishing"].includes(status);
  const live = production.current?.id === deploymentId;
  const visit = live ? production.url : previewUrl;
  const release = { workspace, projectId, production };
  const domains = new Map<string, string>();
  if (previewUrl) domains.set(previewUrl, "Deployment");
  if (deployment.branchUrl) domains.set(deployment.branchUrl, "Branch");
  if (live) domains.set(production.url, "Production");
  const trigger = { push: "Git push", pull_request: "Pull request", manual: "Manual deployment", redeploy: deployment.rebuiltFromId ? "Redeploy" : "Promotion" }[deployment.trigger];

  return <>
    <Link className="guide-link" href={path + "/deployments"}><IconArrowLeft />Deployments</Link>
    <section className="workspace-panel release-panel">
      <header>
        <h1>Deployment details</h1>
        <div className="release-buttons">
          {visit && <Link className={buttonVariants({ variant: "outline" })}
            href={`${path}/logs?deployment=${deploymentId}&range=1440`}>Runtime logs</Link>}
          {!active && <Redeploy workspace={workspace} projectId={projectId} autoAssign={production.autoAssign}
            deployment={{ id: deployment.id, commitSha, commitMessage: deployment.commitMessage, environment, status, branch, createdAt: deployment.createdAt }} />}
          {active && status !== "publishing" && <CancelBuild workspace={workspace} projectId={projectId} deploymentId={deploymentId} />}
          {!live && previewUrl && status === "ready" &&
            <ReleaseAction {...release} key={production.revision} target={{ id: deploymentId, commitSha }}
              action={deployment.previouslyLive ? "rollback" : "promote"} rebuild={environment === "preview"} />}
          {visit && <a className={buttonVariants({ variant: live ? "default" : "outline" })} href={visit} target="_blank" rel="noreferrer">
            {live ? "Visit" : "Visit preview"} <IconArrowUpRight />
          </a>}
        </div>
      </header>
      <div className="release-body">
        {visit && <SitePreview url={visit} />}
        <div className="release-info">
          <div className="release-stats">
            <dl><dt>Status</dt><dd><DeploymentStatus status={status} /></dd></dl>
            <dl><dt>Environment</dt><dd>{targetLabels[environment]}{live && <span className="production-live">Live</span>}</dd></dl>
            <dl><dt>Created</dt><dd><DeploymentTime createdAt={deployment.createdAt} /></dd></dl>
            {buildStartedAt && buildFinishedAt && <dl><dt>Build time</dt><dd>{duration(Date.parse(buildFinishedAt) - Date.parse(buildStartedAt))}</dd></dl>}
          </div>
          {visit && <dl><dt>Domains</dt>{[...domains].reverse().map(([url, label]) => <dd key={url}>
            <span className="domain-label">{label}</span><DomainLink url={url} />
          </dd>)}</dl>}
          <dl><dt>Source</dt>
            <dd><IconGitBranch />{branch}<span className="text-muted-foreground">· {trigger}</span>
              {deployment.pullRequest && <a href={`https://github.com/${repository}/pull/${deployment.pullRequest}`}>#{deployment.pullRequest}</a>}
            </dd>
            <dd><IconGitCommit /><a className="source-commit" title={commitSha} href={`https://github.com/${repository}/commit/${commitSha}`} target="_blank" rel="noreferrer">
              <code>{commitSha.slice(0, 7)}</code> {deployment.commitMessage}
            </a></dd>
            {deployment.rebuiltFromId && <dd><Link href={`${path}/deployments/${deployment.rebuiltFromId}`}>Rebuilt from {deployment.rebuiltFromId.slice(0, 8)}</Link></dd>}
            {deployment.promotedFromId && <dd><Link href={`${path}/deployments/${deployment.promotedFromId}`}>Promoted from {deployment.promotedFromId.slice(0, 8)}</Link></dd>}
          </dl>
        </div>
      </div>
      {active && <p className="repo-notice" role="status">{status === "queued" ? "Waiting for a builder…" :
        status === "preparing" ? (deployment.sourcePrepared ? "Source prepared. Starting the build…" : "Fetching and verifying source…") :
        status === "building" ? "Running isolated build…" : "Publishing and checking the preview…"}</p>}
      {deployment.failureReason && <p className="setup-error form-error" role="alert">{deployment.failureReason}</p>}
    </section>
    <BuildLogs key={deploymentId} projectId={projectId} deploymentId={deploymentId}
      initial={deployment.buildLog} active={active} expanded={active || status === "failed"} />
    <details className="workspace-panel build-section">
      <summary><IconChevronRight /><IconSettings />Build settings</summary>
      <dl className="project-facts">
        <div><dt>Git repository</dt><dd><a href={`https://github.com/${repository}`}>{repository}</a></dd></div>
        <div><dt>Framework</dt><dd>{deployment.framework}</dd></div>
        <div><dt>Root directory</dt><dd><code>{deployment.root}</code></dd></div>
        {deployment.installCommand && <div><dt>Install command</dt><dd><code>{deployment.installCommand}</code></dd></div>}
        {deployment.buildCommand && <div><dt>Build command</dt><dd><code>{deployment.buildCommand}</code></dd></div>}
        {deployment.outputDirectory && <div><dt>Output directory</dt><dd><code>{deployment.outputDirectory}</code></dd></div>}
        {deployment.buildSettings && <>
          <div><dt>Build machine</dt><dd>Node.js {deployment.buildSettings.node} · {deployment.buildSettings.machine === "large" ? "2 vCPU · 4 GB" : "1 vCPU · 2 GB"} · {deployment.buildSettings.minutes} min limit</dd></div>
          <div><dt>Cache</dt><dd>{deployment.buildSettings.restoreCache ? "Reuse when available" : "Clean build"}</dd></div>
          {!!deployment.buildSettings.checks.length && <div><dt>Required checks</dt><dd>{deployment.buildSettings.checks.join(", ")}</dd></div>}
        </>}
        {deployment.outputBytes !== null && <div><dt>Build output</dt><dd>{formatSize(deployment.outputBytes)}</dd></div>}
      </dl>
    </details>
  </>;
}

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
