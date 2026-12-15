import { IconArrowLeft, IconArrowUpRight, IconBrandGithub, IconCircleCheck, IconGitBranch } from "@tabler/icons-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { targetLabels } from "@/types/projects";
import { getDeployment } from "@/lib/api/projects";
import { DeploymentStatus, DeploymentTime } from "@/components/deployments/deployment-summary";
import { Spinner } from "@/components/ui/spinner";
import { CancelBuild } from "@/components/deployments/cancel-build";
import { BuildLogs } from "@/components/deployments/build-progress";
import { ProductionPanel } from "@/components/deployments/production";

type DetailsProps = { path: string; workspace: string; projectId: string; deploymentId: string };

export async function DeploymentDetails({ path, workspace, projectId, deploymentId }: DetailsProps) {
  const deployment = await getDeployment(projectId, deploymentId);
  if (!deployment) return <p role="alert" className="repo-notice">Couldn’t load this deployment. <a href={`${path}/deployments/${deploymentId}`}>Try again</a></p>;
  const { repository, commitSha, branch, status, environment, previewUrl, buildStartedAt, buildFinishedAt } = deployment;

  return <>
    <Link className="guide-link" href={path}><IconArrowLeft aria-hidden="true" />{deployment.projectName}</Link>
    <div className="project-heading deployment-heading">
      <h1>Deployment details</h1>
      <DeploymentStatus status={status} />
      {["queued", "preparing", "building"].includes(status) &&
        <CancelBuild workspace={workspace} projectId={projectId} deploymentId={deploymentId} />}
      {previewUrl && <a className={buttonVariants({ className: "visit-preview" })} href={previewUrl} target="_blank" rel="noreferrer">
        Visit preview <IconArrowUpRight aria-hidden="true" />
      </a>}
    </div>
    <ProductionPanel workspace={workspace} projectId={projectId} production={deployment.production} deployment={deployment} />
    <dl className="workspace-panel project-facts">
      {previewUrl && <div><dt>Preview URL</dt><dd>
        <a className="preview-url" href={previewUrl} target="_blank" rel="noreferrer">{new URL(previewUrl).host}</a>
      </dd></div>}
      <div><dt>Environment</dt><dd>{targetLabels[environment]}</dd></div>
      {deployment.branchUrl && <div><dt>Branch preview</dt><dd>
        <a className="preview-url" href={deployment.branchUrl} target="_blank" rel="noreferrer">{new URL(deployment.branchUrl).host}</a>
      </dd></div>}
      <div><dt>Triggered by</dt><dd>
        {deployment.pullRequest ? <a className="preview-url" href={`https://github.com/${repository}/pull/${deployment.pullRequest}`}>Pull request #{deployment.pullRequest}</a>
          : { push: "Git push", pull_request: "Pull request", manual: "Manual deployment", redeploy: "Promotion" }[deployment.trigger]}
      </dd></div>
      {deployment.promotedFromId && <div><dt>Promoted from</dt><dd>
        <Link className="preview-url" href={`${path}/deployments/${deployment.promotedFromId}`}>Preview {deployment.promotedFromId.slice(0, 8)}</Link>
      </dd></div>}
      <div><dt>Created</dt><dd><DeploymentTime createdAt={deployment.createdAt} /></dd></div>
      {buildStartedAt && buildFinishedAt && <div><dt>Build duration</dt><dd>{duration(buildStartedAt, buildFinishedAt)}</dd></div>}
      {status === "publishing" && <div><dt>Preview</dt><dd aria-live="polite">
        <Spinner />Publishing and checking the preview…
      </dd></div>}
      {(status === "queued" || status === "preparing" || status === "building") &&
        <div><dt>{status === "building" ? "Build" : "Source files"}</dt><dd aria-live="polite">
          <Spinner />{status === "queued" ? "Waiting for a worker" : status === "building"
            ? "Running isolated build…" : deployment.sourcePrepared ? "Waiting for a builder" : "Fetching and verifying source…"}
        </dd></div>}
      {deployment.outputBytes && <div><dt>Build output</dt><dd>
        <IconCircleCheck aria-hidden="true" />{formatSize(deployment.outputBytes)}
      </dd></div>}
      {deployment.failureReason && <div><dt>Failure reason</dt><dd role="alert">{deployment.failureReason}</dd></div>}
      <div><dt>Git repository</dt><dd><IconBrandGithub aria-hidden="true" />{repository}</dd></div>
      <div><dt>Branch</dt><dd><IconGitBranch aria-hidden="true" />{branch}</dd></div>
      <div><dt>Commit</dt><dd className="deployment-commit">
        <a href={`https://github.com/${repository}/commit/${commitSha}`} target="_blank" rel="noreferrer"><code>{commitSha}</code></a>
        {deployment.commitMessage}
      </dd></div>
    </dl>
    <BuildLogs key={deploymentId} projectId={projectId} deploymentId={deploymentId}
      initial={deployment.buildLog} active={["queued", "preparing", "building", "publishing"].includes(status)} />
    <h2 className="section-name">Build settings</h2>
    <dl className="workspace-panel project-facts">
      <div><dt>Framework</dt><dd>{deployment.framework}</dd></div>
      <div><dt>Root directory</dt><dd><code>{deployment.root}</code></dd></div>
      {deployment.installCommand && <div><dt>Install command</dt><dd><code>{deployment.installCommand}</code></dd></div>}
      {deployment.buildCommand && <div><dt>Build command</dt><dd><code>{deployment.buildCommand}</code></dd></div>}
      {deployment.outputDirectory && <div><dt>Output directory</dt><dd><code>{deployment.outputDirectory}</code></dd></div>}
    </dl>
  </>;
}

function duration(start: string, end: string) {
  const seconds = Math.round((Date.parse(end) - Date.parse(start)) / 1000);
  return seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / 1024 ** 2).toFixed(1)} MiB`;
}
