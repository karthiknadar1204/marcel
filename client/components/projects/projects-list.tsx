import { IconBrandGithub, IconGitCommit, IconGitBranch, IconWorld } from "@tabler/icons-react";
import Link from "next/link";
import { getProjects } from "@/lib/api/projects";
import { pageLink } from "@/lib/list-query";
import { targetLabels, type ProjectCard } from "@/types/projects";
import { DeploymentStatus, DeploymentTime } from "@/components/deployments/deployment-summary";
import { ProjectIcon } from "./project-icon";
import { ProjectMenu } from "./project-menu";
import { DeletionRefresh } from "./deletion-refresh";
import { Spinner } from "@/components/ui/spinner";

function Card({ project, path }: { project: ProjectCard; path: string }) {
  const { name, repository, productionUrl, latestId, latestStatus, createdAt, environment } = project;
  if (project.deletionRequestedAt) return <li className="workspace-panel project-tile" role="status">
    <div className="tile-heading">
      <ProjectIcon framework={project.framework} />
      <div className="min-w-0">
        <h2 className="truncate">{name}</h2>
        <span className="tile-domain">Deleting project</span>
      </div>
    </div>
    <div className="tile-tools"><Spinner /></div>
    <div className="tile-activity text-sm text-muted-foreground">
      {project.deletionError
        ? <p className="wrap-anywhere text-amber-300">{project.deletionError} Marcel will retry automatically.</p>
        : <p>Disconnecting custom domains. You can leave this page.</p>}
    </div>
  </li>;
  return <li className="workspace-panel project-tile">
    <div className="tile-heading">
      <ProjectIcon framework={project.framework} />
      <div className="min-w-0">
        <h2><Link href={path} title={name}>{name}</Link></h2>
        {productionUrl
          ? <a className="tile-domain" target="_blank" rel="noreferrer" href={productionUrl}>{new URL(productionUrl).host}</a>
          : <span className="tile-domain">No production deployment</span>}
      </div>
    </div>
    <div className="tile-tools">
      {latestStatus && <DeploymentStatus status={latestStatus} />}
      <ProjectMenu path={path} name={name} repository={repository} />
    </div>
    <div className="tile-activity">
      {latestId && environment ? <Link className="tile-line" href={`${path}/deployments/${latestId}`}
        title={`${targetLabels[environment]} · ${project.branch} · ${project.commitMessage}`}>
        <IconGitCommit /><span>{project.commitMessage || project.branch}</span>
      </Link> : <span className="tile-line"><IconGitBranch />Ready for first deployment</span>}
      <div className="tile-line tile-repo">
        <IconBrandGithub /><a href={`https://github.com/${repository}`} target="_blank" rel="noreferrer">{repository}</a>
        {createdAt && <><span aria-hidden="true">·</span><DeploymentTime createdAt={createdAt} /></>}
      </div>
    </div>
  </li>;
}

export async function WorkspaceProjects({ workspace, query }: { workspace: string; query: string }) {
  const result = await getProjects(query);
  const params = new URLSearchParams(query);
  const page = Number(params.get("page") ?? 1);
  const path = `/${workspace}`;
  if (!result) return <div className="workspace-panel repo-notice" role="alert">Couldn’t load projects. <a href={pageLink(path, query, page)} className="guide-link">Try again</a></div>;
  if (!result.projects.length && (page > 1 || params.has("q") || params.has("status"))) {
    return <div className="workspace-panel clear-results"><h2>No matching projects</h2><Link href={path}>Show all projects</Link></div>;
  }
  if (!result.projects.length) return <section className="first-project workspace-panel">
    <div className="pipeline-diagram" aria-hidden="true">
      <span className="diagram-node"><IconGitBranch /></span><span className="diagram-trace" />
      <span className="diagram-node diagram-core"><span className="marcel-mark" /></span>
      <span className="diagram-trace" /><span className="diagram-node"><IconWorld /></span>
    </div>
    <div className="first-project-copy"><h3>Deploy your first project</h3>
      <p><Link className="underline" href={path + "/import"}>Import a GitHub repository</Link> to get started.</p></div>
  </section>;
  return <>
    {result.projects.some(project => project.deletionRequestedAt) && <DeletionRefresh />}
    <ul className="project-grid" data-layout={params.get("layout")}>
      {result.projects.map(project => <Card key={project.id} project={project} path={`${path}/projects/${project.id}`} />)}
    </ul>
    {(page > 1 || result.hasMore) && <nav className="project-pagination" aria-label="Project pages">
      {page > 1 && <Link className="guide-link" href={pageLink(path, query, page - 1)}>Previous</Link>}
      {result.hasMore && <Link className="guide-link" href={pageLink(path, query, page + 1)}>Next</Link>}
    </nav>}
  </>;
}
