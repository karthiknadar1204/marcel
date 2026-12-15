import { Suspense } from "react";
import { DeploymentSkeleton } from "@/components/workspace/workspace-skeletons";
import { DeploymentDetails } from "@/views/deployment-details";

export const metadata = { title: "Deployment | Marcel" };

export default async function DeploymentPage({ params }: PageProps<"/[workspaceSlug]/projects/[projectId]/deployments/[deploymentId]">) {
  const { workspaceSlug, projectId, deploymentId } = await params;
  const path = `/${workspaceSlug}/projects/${projectId}`;
  return <Suspense key={deploymentId} fallback={<DeploymentSkeleton />}>
    <DeploymentDetails path={path} workspace={workspaceSlug} projectId={projectId} deploymentId={deploymentId} />
  </Suspense>;
}
