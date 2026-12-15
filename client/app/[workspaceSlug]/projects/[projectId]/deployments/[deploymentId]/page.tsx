import { IconArrowLeft, IconArrowUpRight, IconBrandGithub, IconCircleCheck, IconGitBranch } from "@tabler/icons-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { buttonVariants } from "@/components/ui/button";
import { targetLabels } from "@/lib/projects";
import { getDeployment, requireWorkspaceUser } from "@/lib/session";
import { SessionUnavailable } from "@/app/session-unavailable";
import { Workspace } from "../../../../workspace";
import { DeploymentSkeleton } from "../../../../workspace-skeletons";
import { DeploymentStatus, DeploymentTime } from "../../../../deployment-summary";
import { BuildProgress } from "./build-progress";
import { ProductionPanel } from "../../production";

export const metadata: Metadata = { title: "Deployment | Marcel" };

export default async function DeploymentPage({ params }: PageProps<"/[workspaceSlug]/projects/[projectId]/deployments/[deploymentId]">) {
  const { workspaceSlug, projectId, deploymentId } = await params;
  const user = await requireWorkspaceUser(workspaceSlug, "/login");
  if (!user) return <SessionUnavailable />;
  const path = `/${workspaceSlug}/projects/${projectId}`;
  return <Workspace user={user}>
    <div className="repo-import">
      <Suspense key={deploymentId} fallback={<DeploymentSkeleton />}>
        <DeploymentDetails path={path} workspace={workspaceSlug} projectId={projectId} deploymentId={deploymentId} />
      </Suspense>
    </div>
  </Workspace>;
}

type DetailsProps = { path: string; workspace: string; projectId: string; deploymentId: string };

async function DeploymentDetails({ path, workspace, projectId, deploymentId }: DetailsProps) {
  const deployment = await getDeployment(projectId, deploymentId);
  if (!deployment) return <p role="alert" className="repo-notice">Couldn’t load this deployment. <a href={`${path}/deployments/${deploymentId}`}>Try again</a></p>;
  const { repository, commitSha, branch, status, environment, previewUrl, buildStartedAt, buildFinishedAt } = deployment;

  return <>
    <Link className="guide-link" href={path}><IconArrowLeft aria-hidden="true" />{deployment.projectName}</Link>
    <div className="project-heading deployment-heading">
      <h1>Deployment details</h1>
      <DeploymentStatus status={status} />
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
      {deployment.promotedFromId && <div><dt>Promoted from</dt><dd>
        <Link className="preview-url" href={`${path}/deployments/${deployment.promotedFromId}`}>Preview {deployment.promotedFromId.slice(0, 8)}</Link>
      </dd></div>}
      <div><dt>Created</dt><dd><DeploymentTime createdAt={deployment.createdAt} /></dd></div>
      {buildStartedAt && buildFinishedAt && <div><dt>Build duration</dt><dd>{duration(buildStartedAt, buildFinishedAt)}</dd></div>}
      {status === "publishing" && <div><dt>Preview</dt><dd aria-live="polite">
        <BuildProgress label="Publishing files and checking the preview…" />
      </dd></div>}
      {(status === "queued" || status === "preparing" || status === "building") &&
        <div><dt>{status === "building" ? "Build" : "Source files"}</dt><dd aria-live="polite">
          <BuildProgress label={status === "queued" ? "Waiting for a worker" : status === "building"
            ? "Running isolated build…" : deployment.sourcePrepared ? "Waiting for a builder" : "Fetching and verifying source…"} />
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
    {deployment.buildLog && <section aria-label="Build logs">
      <h2 className="section-name">Build logs</h2>
      <pre className="workspace-panel build-log" tabIndex={0}>{deployment.buildLog}</pre>
    </section>}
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
