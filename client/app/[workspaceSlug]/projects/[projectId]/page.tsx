import { IconArrowLeft, IconBrandGithub, IconDownload, IconGitBranch } from "@tabler/icons-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { buttonVariants } from "@/components/ui/button";
import { targetLabels } from "@/lib/projects";
import { getProject, requireWorkspaceUser } from "@/lib/session";
import { SessionUnavailable } from "@/app/session-unavailable";
import { ProjectSetup } from "../../import/project-setup";
import { ProjectOverviewSkeleton, ProjectSetupSkeleton } from "../../workspace-skeletons";
import { Workspace } from "../../workspace";
import { DeleteProject } from "./delete-project";
import { DeployProject } from "./deploy-project";
import { ProductionPanel } from "./production";
import { RecentDeployments } from "../../deployment-summary";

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

type DetailProps = { workspace: string; id: string; editing: boolean; existing: boolean };

async function ProjectDetails({ workspace, id, editing, existing }: DetailProps) {
  const project = await getProject(id);
  const path = `/${workspace}/projects/${id}`;
  if (!project) return <p role="alert" className="repo-notice">Couldn’t load this project. <a href={path}>Try again</a></p>;
  if (editing) return <>
    <h1>Edit project</h1>
    <ProjectSetup project={project} workspace={workspace} />
  </>;

  return <>
    <div className="project-heading"><h1>{project.name}</h1>
      <Link className={buttonVariants({ variant: "outline", className: "edit-project" })} href={`${path}?edit=1`}>Edit setup</Link>
      {project.source && <DeployProject key={`${project.updatedAt}-${project.deployments[0]?.id}-${project.production.autoAssign}`}
        workspace={workspace} id={project.id} autoAssign={project.production.autoAssign}
        commitSha={project.source.sha} projectUpdatedAt={project.updatedAt} />}
    </div>
    {existing && <p role="status" className="repo-notice">This repository and directory were already imported. Your saved settings are unchanged.</p>}
    {!project.source && <p className="repo-notice">Select a commit in <Link href={`${path}?edit=1`}>Edit setup</Link> before deploying.</p>}
    <ProductionPanel workspace={workspace} projectId={id} production={project.production} />
    <div className="production-line">
      <h2 className="section-name">Recent deployments</h2>
      <Link className="production-history" href={`${path}/deployments`}>View all</Link>
    </div>
    <RecentDeployments path={path} deployments={project.deployments} currentId={project.production.current?.id} />
    <h2 className="section-name">Project settings</h2>
    <dl className="workspace-panel project-facts">
      <div><dt>Git repository</dt><dd><IconBrandGithub />{project.repository}</dd></div>
      <div><dt>Branch</dt><dd><IconGitBranch />{project.source?.branch ?? project.branch}</dd></div>
      {project.source && <div><dt>Commit</dt><dd>
        <a className="guide-link" href={`https://github.com/${project.repository}/commit/${project.source.sha}`} target="_blank" rel="noreferrer"><code>{project.source.sha.slice(0, 7)}</code></a>
        {project.source.message}
      </dd></div>}
      <div><dt>Root directory</dt><dd><code>{project.root}</code></dd></div>
      {project.source && <>
        <div><dt>Framework</dt><dd>{project.source.framework}</dd></div>
        {project.source.packageManager && <div><dt>Package manager</dt><dd>{project.source.packageManager}</dd></div>}
        {project.source.installCommand && <div><dt>Install command</dt><dd><code>{project.source.installCommand}</code></dd></div>}
        {project.source.buildCommand && <div><dt>Build command</dt><dd><code>{project.source.buildCommand}</code></dd></div>}
        {project.source.outputDirectory && <div><dt>Output directory</dt><dd><code>{project.source.outputDirectory}</code></dd></div>}
      </>}
      <div><dt>Environment variables</dt><dd>{project.variables.length ? project.variables.map(({key, target}) =>
        <code key={`${key}:${target}`}>{key} · {targetLabels[target]}</code>) : "None"}</dd></div>
    </dl>
    <div className="project-management">
      {project.source && <a className="guide-link" href={`/api/projects/${project.id}/archive`} download><IconDownload />Download source</a>}
      <DeleteProject workspace={workspace} id={project.id} name={project.name} />
    </div>
  </>;
}
