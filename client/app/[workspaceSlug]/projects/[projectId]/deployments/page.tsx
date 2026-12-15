import type { Metadata } from "next";
import { Suspense } from "react";
import { requireWorkspaceUser } from "@/lib/api/session";
import { SessionUnavailable } from "@/components/auth/session-unavailable";
import { Workspace } from "@/components/workspace/workspace";
import { HistorySkeleton } from "@/components/workspace/workspace-skeletons";
import { DeploymentHistory } from "@/views/deployment-history";

export const metadata: Metadata = { title: "Deployments | Marcel" };

export default async function DeploymentsPage({ params, searchParams }: PageProps<"/[workspaceSlug]/projects/[projectId]/deployments">) {
  const { workspaceSlug, projectId } = await params;
  const user = await requireWorkspaceUser(workspaceSlug, "/login");
  if (!user) return <SessionUnavailable />;
  const query = await searchParams;
  const view = query.view === "releases" ? "releases" : "deployments";
  const requested = Number(query.page);
  const page = Number.isInteger(requested) && requested > 0 && requested <= 100000 ? requested : 1;

  return <Workspace user={user}>
    <div className="repo-import">
      <Suspense key={`${projectId}-${view}-${page}`} fallback={<HistorySkeleton />}>
        <DeploymentHistory workspace={workspaceSlug} projectId={projectId} view={view} page={page} />
      </Suspense>
    </div>
  </Workspace>;
}
