import { IconBrandGithub, IconDownload, IconGitBranch } from "@tabler/icons-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { getProject } from "@/lib/api/projects";
import { ProjectSetup } from "@/components/projects/project-setup";
import { BuildConfiguration } from "@/components/projects/build-settings";
import { DeleteProject } from "@/components/projects/delete-project";

type Props = { workspace: string; id: string; editing: boolean };

export async function ProjectSettings({ workspace, id, editing }: Props) {
  const project = await getProject(id);
  const path = `/${workspace}/projects/${id}`;
  if (!project) return <p role="alert">Couldn’t load settings. Refresh to try again.</p>;
  if (editing) return <div className="project-settings">
    <h1>Edit project</h1>
    <ProjectSetup project={project} workspace={workspace} />
  </div>;

  return <div className="project-settings">
    <div className="project-heading"><h1>Settings</h1>
      <Link className={buttonVariants({ variant: "outline" })} href={path + "/settings?edit=1"}>Edit setup</Link>
    </div>
    <dl className="workspace-panel project-facts">
      <div><dt>Git repository</dt><dd><IconBrandGithub />{project.repository}</dd></div>
      <div><dt>Git deployments</dt><dd>{project.automaticBuilds
        ? <><IconGitBranch />{project.branch} → Production · Other branches → Preview</>
        : "Manual only"}</dd></div>
      <div><dt>Selected branch</dt><dd><IconGitBranch />{project.source?.branch ?? project.branch}</dd></div>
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
      <div><dt>Environment variables</dt><dd><Link className="preview-url" href={path + "/environment"}>Manage variables ({project.variables.length})</Link></dd></div>
    </dl>
    <BuildConfiguration key={id} workspace={workspace} id={id} initial={project.buildSettings}
      updatedAt={project.updatedAt} source={project.source && { installCommand: project.source.installCommand,
        buildCommand: project.source.buildCommand, outputDirectory: project.source.outputDirectory }} />
    <div className="project-management">
      {project.source && <a className="guide-link" href={`/api/projects/${project.id}/archive`} download><IconDownload />Download source</a>}
      <DeleteProject workspace={workspace} id={project.id} name={project.name} domains={project.customDomains} />
    </div>
  </div>;
}
