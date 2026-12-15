import type { Metadata } from "next";
import { Suspense } from "react";
import { requireWorkspaceUser } from "@/lib/api/session";
import { SessionUnavailable } from "@/components/auth/session-unavailable";
import { Workspace } from "@/components/workspace/workspace";
import { DeploymentSkeleton } from "@/components/workspace/workspace-skeletons";
import { DeploymentDetails } from "@/views/deployment-details";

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
