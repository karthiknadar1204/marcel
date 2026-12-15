import { releaseOptions } from "@/lib/runtime";
import { getProject } from "@/lib/api/projects";
import { RuntimeView } from "@/views/runtime";

export const metadata = { title: "Traces | Marcel" };

export default async function Traces({ params }: PageProps<"/[workspaceSlug]/projects/[projectId]/traces">) {
  const { workspaceSlug, projectId } = await params;
  const project = await getProject(projectId);
  const releases = releaseOptions(project?.deployments ?? []);
  return <RuntimeView releases={releases} workspace={workspaceSlug} id={projectId} view="traces" />;
}
