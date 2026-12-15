import Link from "next/link";
import { BuildLogs } from "@/components/deployments/build-progress";
import { DeploymentStatus, DeploymentTime } from "@/components/deployments/deployment-summary";
import { getDeployment, getProject } from "@/lib/api/projects";

export const metadata = { title: "Build logs | Marcel" };

export default async function Logs({ params, searchParams }: PageProps<"/[workspaceSlug]/projects/[projectId]/build-logs">) {
  const { workspaceSlug, projectId } = await params;
  const project = await getProject(projectId);
  if (!project) return <p role="alert">Couldn’t load deployments. Refresh to try again.</p>;
  const { deployment } = await searchParams;
  const id = typeof deployment === "string" ? deployment : project.deployments[0]?.id;
  const selected = id ? await getDeployment(projectId, id) : null;
  const path = `/${workspaceSlug}/projects/${projectId}`;
  return <>
    <div className="project-heading"><h1>Build logs</h1><Link className="guide-link" href={path + "/logs"}>Runtime logs</Link><Link className="guide-link" href={path + "/deployments"}>All deployments</Link></div>
    {selected ? <>
      <nav className="log-tabs" aria-label="Recent builds">
        {project.deployments.map(item => <Link key={item.id} href={`${path}/build-logs?deployment=${item.id}`}
          title={item.commitMessage} aria-current={selected.id === item.id ? "page" : undefined}>
          <code>{item.commitSha.slice(0, 7)}</code> {item.environment}
        </Link>)}
      </nav>
      <div className="log-context">
        <DeploymentStatus status={selected.status} />
        <Link href={`${path}/deployments/${selected.id}`}>{selected.commitMessage || selected.branch}</Link>
        <DeploymentTime createdAt={selected.createdAt} />
      </div>
      <BuildLogs key={selected.id} projectId={projectId} deploymentId={selected.id} initial={selected.buildLog}
        active={["queued", "preparing", "building", "publishing"].includes(selected.status)} expanded />
    </> : <p className="workspace-panel repo-notice">{id ? "Couldn’t load this build. Refresh to try again." : "Build logs will appear after your first deployment."}</p>}
  </>;
}
