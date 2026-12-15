import { IconArrowLeft, IconBrandGithub, IconCircleCheck, IconGitBranch } from "@tabler/icons-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { targetLabels } from "@/lib/projects";
import { getDeployment, requireWorkspaceUser } from "@/lib/session";
import { Workspace } from "../../../../workspace";
import { DeploymentSkeleton } from "../../../../workspace-skeletons";
import { DeploymentStatus, DeploymentTime } from "../../../../deployment-summary";
import { SourceProgress } from "./source-progress";

export const metadata: Metadata = { title: "Deployment | Marcel" };

export default async function DeploymentPage({ params }: PageProps<"/[workspaceSlug]/projects/[projectId]/deployments/[deploymentId]">) {
  const { workspaceSlug, projectId, deploymentId } = await params;
  const user = await requireWorkspaceUser(workspaceSlug, "/login");
  const path = `/${workspaceSlug}/projects/${projectId}`;
  return <Workspace user={user}>
    <div className="repo-import">
      <Suspense key={deploymentId} fallback={<DeploymentSkeleton />}>
        <DeploymentDetails path={path} projectId={projectId} deploymentId={deploymentId} />
      </Suspense>
    </div>
  </Workspace>;
}

async function DeploymentDetails({ path, projectId, deploymentId }: { path: string; projectId: string; deploymentId: string }) {
  const deployment = await getDeployment(projectId, deploymentId);
  if (!deployment) return <p role="alert" className="repo-notice">Couldn’t load this deployment. <a href={`${path}/deployments/${deploymentId}`}>Try again</a></p>;
  const { repository, commitSha, branch, status, environment } = deployment;

  return <>
    <Link className="guide-link" href={path}><IconArrowLeft aria-hidden="true" />{deployment.projectName}</Link>
    <div className="project-heading">
      <h1>Deployment details</h1>
      <DeploymentStatus status={status} />
    </div>
    <dl className="workspace-panel project-facts">
      <div><dt>Environment</dt><dd>{targetLabels[environment]}</dd></div>
      <div><dt>Created</dt><dd><DeploymentTime createdAt={deployment.createdAt} /></dd></div>
      {(status === "queued" || status === "preparing") && <div><dt>Source files</dt><dd aria-live="polite">
        {deployment.sourcePrepared
          ? <><IconCircleCheck aria-hidden="true" />Verified and ready for build</>
          : <SourceProgress queued={status === "queued"} />}
      </dd></div>}
      {deployment.failureReason && <div><dt>Failure reason</dt><dd role="alert">{deployment.failureReason}</dd></div>}
      <div><dt>Git repository</dt><dd><IconBrandGithub aria-hidden="true" />{repository}</dd></div>
      <div><dt>Branch</dt><dd><IconGitBranch aria-hidden="true" />{branch}</dd></div>
      <div><dt>Commit</dt><dd className="deployment-commit">
        <a href={`https://github.com/${repository}/commit/${commitSha}`} target="_blank" rel="noreferrer"><code>{commitSha}</code></a>
        {deployment.commitMessage}
      </dd></div>
    </dl>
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
