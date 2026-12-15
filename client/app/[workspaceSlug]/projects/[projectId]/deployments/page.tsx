import { Suspense } from "react";
import { HistorySkeleton } from "@/components/workspace/workspace-skeletons";
import { listQuery } from "@/lib/list-query";
import { DeploymentHistory } from "@/views/deployment-history";

export const metadata = { title: "Deployments | Marcel" };

export default async function DeploymentsPage({ params, searchParams }: PageProps<"/[workspaceSlug]/projects/[projectId]/deployments">) {
  const { workspaceSlug, projectId } = await params;
  const query = listQuery(await searchParams, "deployments");
  return <Suspense fallback={<HistorySkeleton />}>
    <DeploymentHistory workspace={workspaceSlug} projectId={projectId} query={query.toString()} />
  </Suspense>;
}
