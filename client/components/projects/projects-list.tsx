import { IconArrowUpRight, IconFolder, IconPlus } from "@tabler/icons-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { buttonVariants } from "@/components/ui/button";
import { getProjects } from "@/lib/api/projects";
import { DeploymentStatus } from "@/components/deployments/deployment-summary";

export async function WorkspaceProjects({ workspace, page, children }: { workspace: string; page: number; children: ReactNode }) {
  const result = await getProjects(page);
  if (!result) return <div className="workspace-panel repo-notice" role="alert">Couldn’t load projects. <a href={`/${workspace}`} className="guide-link">Try again</a></div>;
  if (!result.projects.length && page === 1) return children;
  return <>
    <div className="projects-title"><h2 className="section-name">Projects</h2>
      <Link className={buttonVariants({ variant: "outline" })} href={`/${workspace}/import`}><IconPlus aria-hidden="true" />Import project</Link>
    </div>
    <ul className="workspace-panel project-list">
      {result.projects.map(project => <li key={project.id}><Link href={`/${workspace}/projects/${project.id}`}>
        <span className="provider-symbol"><IconFolder aria-hidden="true" /></span>
        <div><strong>{project.name}</strong><small>{project.repository} · {project.root}</small></div>
        {project.latestStatus
          ? <DeploymentStatus status={project.latestStatus} />
          : <span className="project-label">Imported</span>}
        <IconArrowUpRight aria-hidden="true" />
      </Link></li>)}
    </ul>
    {(page > 1 || result.hasMore) && <nav className="project-pagination" aria-label="Project pages">
      {page > 1 && <Link className="guide-link" href={`/${workspace}?page=${result.projects.length ? page - 1 : 1}`}>Previous</Link>}
      {result.hasMore && <Link className="guide-link" href={`/${workspace}?page=${page + 1}`}>Next</Link>}
    </nav>}
  </>;
}
