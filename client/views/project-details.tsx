import Link from "next/link";
import { getProject } from "@/lib/api/projects";
import { DeployProject } from "@/components/deployments/deploy-project";
import { ProductionPanel } from "@/components/deployments/production";
import { RecentDeployments } from "@/components/deployments/deployment-summary";

type DetailProps = { workspace: string; id: string; existing: boolean };

export async function ProjectDetails({ workspace, id, existing }: DetailProps) {
  const project = await getProject(id);
  const path = `/${workspace}/projects/${id}`;
  if (!project) return <p role="alert" className="repo-notice">Couldn’t load this project. <a href={path}>Try again</a></p>;
  return <>
    <div className="project-heading">
      <h1>Overview</h1>
      {project.source && <DeployProject key={`${project.updatedAt}-${project.deployments[0]?.id}-${project.production.autoAssign}`}
        workspace={workspace} id={id} autoAssign={project.production.autoAssign}
        commitSha={project.source.sha} projectUpdatedAt={project.updatedAt} />}
    </div>
    {existing && <p role="status" className="repo-notice">This repository and directory were already imported. Your saved settings are unchanged.</p>}
    {!project.source && <p className="repo-notice">Select a commit in <Link href={path + "/settings?edit=1"}>Edit setup</Link> before deploying.</p>}
    <ProductionPanel workspace={workspace} project={project} />
    <div className="production-line">
      <h2>Recent deployments</h2>
      <Link className="production-history" href={path + "/deployments"}>View all</Link>
    </div>
    <RecentDeployments path={path} deployments={project.deployments} currentId={project.production.current?.id} />
  </>;
}
