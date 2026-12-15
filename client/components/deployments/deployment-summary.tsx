import { IconChevronRight, IconGitBranch, IconHistory } from "@tabler/icons-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { targetLabels, type DeploymentSummary } from "@/types/projects";
import { getProjects } from "@/lib/api/projects";

export function DeploymentStatus({ status }: Pick<DeploymentSummary, "status">) {
  return <Badge variant="outline" className="deployment-status" data-status={status}>
    {status[0].toUpperCase() + status.slice(1)}
  </Badge>;
}

export function DeploymentTime({ createdAt }: Pick<DeploymentSummary, "createdAt">) {
  return <time dateTime={createdAt}>{new Date(createdAt).toLocaleString("en-GB", {
    dateStyle: "medium", timeStyle: "medium", timeZone: "UTC",
  })} UTC</time>;
}

function NoDeployments() {
  return <div className="workspace-panel deployment-empty">
    <IconHistory aria-hidden="true" /><h3>No deployments yet</h3>
  </div>;
}

export async function WorkspaceDeployments({ workspace, page }: { workspace: string; page: number }) {
  const result = await getProjects(page);
  if (!result) return <p className="workspace-panel repo-notice">Couldn’t load deployments.</p>;
  if (!result.deployments.length) return <NoDeployments />;
  return <ul className="workspace-panel deployment-list">
    {result.deployments.map(item => <li key={item.id}>
      <Link href={`/${workspace}/projects/${item.projectId}/deployments/${item.id}`}>
        <span className="deployment-source"><span>{item.projectName}</span>
          <span>{targetLabels[item.environment]} · <DeploymentTime createdAt={item.createdAt} /></span>
        </span>
        <DeploymentStatus status={item.status} />
      </Link>
    </li>)}
  </ul>;
}

type ListProps = { path: string; deployments: DeploymentSummary[]; currentId: string | undefined };

export function RecentDeployments({ path, deployments, currentId }: ListProps) {
  if (!deployments.length) return <NoDeployments />;

  return <ul className="workspace-panel deployment-list">
    {deployments.map(item => <li key={item.id}>
      <Link href={`${path}/deployments/${item.id}`}>
        <span className="deployment-target"><strong>{targetLabels[item.environment]}</strong>
          {item.id === currentId ? <span className="production-live">Live</span> : <DeploymentStatus status={item.status} />}
        </span>
        <span className="deployment-source">
          <span><IconGitBranch aria-hidden="true" />{item.branch}</span>
          <span><code>{item.commitSha.slice(0, 7)}</code> {item.commitMessage}</span>
        </span>
        <DeploymentTime createdAt={item.createdAt} />
        <IconChevronRight aria-hidden="true" />
      </Link>
    </li>)}
  </ul>;
}
