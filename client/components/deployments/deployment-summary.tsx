import { IconChevronRight, IconGitBranch, IconHistory } from "@tabler/icons-react";
import { cache } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { targetLabels, type DeploymentSummary } from "@/types/projects";

export function duration(ms: number) {
  const seconds = Math.round(ms / 1000);
  return seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}

export function DeploymentStatus({ status }: Pick<DeploymentSummary, "status">) {
  return <Badge variant="outline" className="deployment-status" data-status={status}>
    {status[0].toUpperCase() + status.slice(1)}
  </Badge>;
}

const requestTime = cache(() => Date.now());

export function DeploymentTime({ createdAt }: Pick<DeploymentSummary, "createdAt">) {
  const date = new Date(createdAt);
  const minutes = Math.max(0, Math.floor((requestTime() - date.getTime()) / 60000));
  const relative = minutes < 1 ? "Just now" : minutes < 60 ? `${minutes}m ago` :
    minutes < 1440 ? `${Math.floor(minutes / 60)}h ago` : minutes < 10080 ? `${Math.floor(minutes / 1440)}d ago` :
    date.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  return <time dateTime={createdAt} title={date.toUTCString()}>{relative}</time>;
}

type ListProps = { path: string; deployments: DeploymentSummary[]; currentId: string | undefined };

export function RecentDeployments({ path, deployments, currentId }: ListProps) {
  if (!deployments.length) return <div className="workspace-panel deployment-empty">
    <IconHistory aria-hidden="true" /><h3>No deployments yet</h3>
  </div>;
  return <ul className="workspace-panel deployment-list">
    {deployments.map(item => <li key={item.id}>
      <Link href={`${path}/deployments/${item.id}`}>
        <span className="row-message" title={item.commitMessage}>{item.commitMessage || "Untitled commit"}</span>
        <span className="row-status"><DeploymentStatus status={item.status} />
          {item.buildDurationMs !== undefined && <small>{duration(item.buildDurationMs)}</small>}
        </span>
        <span className="row-environment" data-live={item.id === currentId}>
          {targetLabels[item.environment]}{item.id === currentId && " · Live"}
        </span>
        <code title={item.commitSha}>{item.commitSha.slice(0, 7)}</code>
        <span className="row-branch" title={item.branch}><IconGitBranch />{item.branch}</span>
        <DeploymentTime createdAt={item.createdAt} />
        <IconChevronRight aria-hidden="true" />
      </Link>
    </li>)}
  </ul>;
}
