import { releaseOptions } from "@/lib/runtime";
import { getProject } from "@/lib/api/projects";
import { RuntimeView } from "@/views/runtime";

export const metadata = { title: "Logs | Marcel" };

export default async function Logs({ params }: PageProps<"/[workspaceSlug]/projects/[projectId]/logs">) {
  const { workspaceSlug, projectId } = await params;
  const project = await getProject(projectId);
  const releases = releaseOptions(project?.deployments ?? []);
  return <RuntimeView releases={releases} workspace={workspaceSlug} id={projectId} view="logs" />;
}
