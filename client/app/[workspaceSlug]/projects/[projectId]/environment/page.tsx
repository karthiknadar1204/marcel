import Link from "next/link";
import { ProjectSetup } from "@/components/projects/project-setup";
import { getProject } from "@/lib/api/projects";

export const metadata = { title: "Environment variables | Marcel" };

export default async function Environment({ params }: PageProps<"/[workspaceSlug]/projects/[projectId]/environment">) {
  const { workspaceSlug, projectId } = await params;
  const project = await getProject(projectId);
  if (!project) return <p role="alert">Couldn’t load variables. Refresh to try again.</p>;
  return <div className="project-settings">
    <h1>Environment variables</h1>
    <p>Changes apply to new deployments. Leave a saved value blank to keep it.</p>
    {project.source ? <ProjectSetup workspace={workspaceSlug} project={project} variablesOnly /> :
      <Link className="guide-link" href={`/${workspaceSlug}/projects/${projectId}/settings?edit=1`}>Select a source first</Link>}
  </div>;
}
