import { IconArrowLeft } from "@tabler/icons-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireWorkspaceUser } from "@/lib/api/session";
import { SessionUnavailable } from "@/components/auth/session-unavailable";
import { ProjectOverviewSkeleton, ProjectSetupSkeleton } from "@/components/workspace/workspace-skeletons";
import { Workspace } from "@/components/workspace/workspace";
import { ProjectDetails } from "@/views/project-details";

export const metadata: Metadata = { title: "Project | Marcel" };

export default async function ProjectPage({ params, searchParams }: PageProps<"/[workspaceSlug]/projects/[projectId]">) {
  const { workspaceSlug, projectId } = await params;
  const user = await requireWorkspaceUser(workspaceSlug, "/login");
  if (!user) return <SessionUnavailable />;
  const { edit, existing } = await searchParams;
  const editing = edit === "1";
  return <Workspace user={user}>
    <div className="repo-import">
      <Link className="guide-link" href={`/${workspaceSlug}`}><IconArrowLeft aria-hidden="true" />Overview</Link>
      <Suspense key={projectId} fallback={editing ? <ProjectSetupSkeleton /> : <ProjectOverviewSkeleton />}>
        <ProjectDetails workspace={workspaceSlug} id={projectId} editing={editing} existing={existing === "1"} />
      </Suspense>
    </div>
  </Workspace>;
}
