import { ProjectAnalytics } from "@/components/analytics/analytics";
import { getProject, getDomains } from "@/lib/api/projects";

export const metadata = { title: "Web Analytics | Marcel" };

export default async function AnalyticsPage({ params }: PageProps<"/[workspaceSlug]/projects/[projectId]/analytics">) {
  const { projectId } = await params;
  const [project, domains] = await Promise.all([getProject(projectId), getDomains(projectId)]);
  if (!project) return null;
  return <ProjectAnalytics name={project.name} production={project.production.url}
    previews={domains?.branches.map(branch => branch.url) ?? []} />;
}
