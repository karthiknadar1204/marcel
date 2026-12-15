import { getProject } from "@/lib/api/projects";
import { RuntimeView } from "@/views/runtime";

export const metadata = { title: "Logs | Marcel" };

export default async function Logs({ params }: PageProps<"/[workspaceSlug]/projects/[projectId]/logs">) {
  const { workspaceSlug, projectId } = await params;
  const project = await getProject(projectId);
  const releases = project?.deployments.map(item => ({ id: item.id, label: item.commitSha.slice(0, 7) + " · " + item.branch }));
  return <RuntimeView releases={releases} workspace={workspaceSlug} id={projectId} view="logs" />;
}
