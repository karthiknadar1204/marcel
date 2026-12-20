import { releaseOptions } from "@/lib/runtime";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ProjectOverviewSkeleton } from "@/components/workspace/workspace-skeletons";
import { SessionUnavailable } from "@/components/auth/session-unavailable";
import { Workspace } from "@/components/workspace/workspace";
import { getProject } from "@/lib/api/projects";
import { requireWorkspaceUser, type WorkspaceUser } from "@/lib/api/session";
import "@/styles/project-shell.css";
import "@/styles/runtime.css";

export default async function ProjectLayout({ params, children }: LayoutProps<"/[workspaceSlug]/projects/[projectId]">) {
  const { workspaceSlug, projectId } = await params;
  const user = await requireWorkspaceUser(workspaceSlug, "/login");
  if (!user) return <SessionUnavailable />;
  return <Suspense fallback={<Workspace user={user}><ProjectOverviewSkeleton /></Workspace>}>
    <ProjectFrame user={user} projectId={projectId}>{children}</ProjectFrame>
  </Suspense>;
}

async function ProjectFrame({ user, projectId, children }: { user: WorkspaceUser; projectId: string; children: React.ReactNode }) {
  const project = await getProject(projectId);
  const workspaceSlug = user.workspaceSlug;
  if (project?.deletionRequestedAt) redirect(`/${workspaceSlug}`);
  if (!project) return <Workspace user={user}><p role="alert">Couldn’t load the project. <a href={`/${workspaceSlug}/projects/${projectId}`}>Try again</a></p></Workspace>;

  return <Workspace user={user} project={{ id: project.id, name: project.name,
    releases: releaseOptions(project.deployments),
    framework: project.source?.framework ?? null }}>
    {children}
  </Workspace>;
}
