import { Suspense } from "react";
import { ProjectSetupSkeleton } from "@/components/workspace/workspace-skeletons";
import { ProjectSettings } from "@/views/project-settings";

export const metadata = { title: "Settings | Marcel" };

export default async function Settings({ params, searchParams }: PageProps<"/[workspaceSlug]/projects/[projectId]/settings">) {
  const { workspaceSlug, projectId } = await params;
  const editing = (await searchParams).edit === "1";
  return <Suspense fallback={<ProjectSetupSkeleton />}>
    <ProjectSettings workspace={workspaceSlug} id={projectId} editing={editing} />
  </Suspense>;
}
