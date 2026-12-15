import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ProjectOverviewSkeleton } from "@/components/workspace/workspace-skeletons";
import { ProjectDetails } from "@/views/project-details";

export const metadata = { title: "Overview | Marcel" };

export default async function ProjectPage({ params, searchParams }: PageProps<"/[workspaceSlug]/projects/[projectId]">) {
  const { workspaceSlug, projectId } = await params;
  const { edit, existing } = await searchParams;
  if (edit === "1") redirect(`/${workspaceSlug}/projects/${projectId}/settings?edit=1`);
  return <Suspense fallback={<ProjectOverviewSkeleton />}>
    <ProjectDetails workspace={workspaceSlug} id={projectId} existing={existing === "1"} />
  </Suspense>;
}
