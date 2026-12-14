import { IconArrowLeft, IconBrandGithub, IconGitBranch, IconHistory } from "@tabler/icons-react";
import type { Metadata } from "next";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { targetLabels } from "@/lib/projects";
import { getProject, requireWorkspaceUser } from "@/lib/session";
import { ProjectSetup } from "../../import/project-setup";
import { Workspace } from "../../workspace";
import { DeleteProject } from "./delete-project";

export const metadata: Metadata = { title: "Project | Marcel" };

export default async function ProjectPage({ params, searchParams }: PageProps<"/[workspaceSlug]/projects/[projectId]">) {
  const { workspaceSlug, projectId } = await params;
  const user = await requireWorkspaceUser(workspaceSlug, "/login");
  const project = await getProject(projectId);
  const { edit, existing } = await searchParams;
  const path = `/${workspaceSlug}/projects/${projectId}`;

  return <Workspace user={user}>
    <div className="repo-import project-overview">
      <Link className="guide-link" href={`/${workspaceSlug}`}><IconArrowLeft aria-hidden="true" />Overview</Link>
      {!project ? <p role="alert" className="repo-notice">Couldn’t load this project. <a href={path}>Try again</a></p> :
        edit === "1" ? <>
          <h1>Edit project</h1>
          <ProjectSetup project={project} workspace={workspaceSlug} />
        </> : <>
          <div className="project-heading"><h1>{project.name}</h1>
            <Link className={buttonVariants({ variant: "outline", className: "edit-project" })} href={`${path}?edit=1`}>Edit setup</Link>
          </div>
          {existing === "1" && <p role="status" className="repo-notice">This repository and directory were already imported. Your saved settings are unchanged.</p>}
          <dl className="workspace-panel project-facts">
            <div><dt>Git repository</dt><dd><IconBrandGithub />{project.repository}</dd></div>
            <div><dt>Default branch</dt><dd><IconGitBranch />{project.branch}</dd></div>
            <div><dt>Root directory</dt><dd><code>{project.root}</code></dd></div>
            <div><dt>Environment variables</dt><dd>{project.variables.length ? project.variables.map(({key, target}) =>
              <code key={`${key}:${target}`}>{key} · {targetLabels[target]}</code>) : "None"}</dd></div>
          </dl>
          <h2 className="section-name">Deployments</h2>
          <div className="workspace-panel deployment-empty"><IconHistory aria-hidden="true" /><div><h3>No deployments yet</h3></div></div>
          <div className="project-management"><DeleteProject workspace={workspaceSlug} id={project.id} name={project.name} /></div>
        </>}
    </div>
  </Workspace>;
}
