"use client";

import { IconArrowLeft, IconArrowUpRight, IconBrandGithub, IconFolder, IconGitBranch, IconHistory, IconPlus } from "@tabler/icons-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { DraftOverviewSkeleton, ProjectListSkeleton } from "./workspace-skeletons";
import { buttonVariants } from "@/components/ui/button";
import { useProjectDrafts } from "@/lib/project-drafts";

export function WorkspaceProjects({ workspace, children }: { workspace: string; children: ReactNode }) {
  const drafts = useProjectDrafts(workspace);
  if (!drafts) return <ProjectListSkeleton />;
  if (!drafts.length) return children;
  return <>
    <div className="drafts-title"><h2 className="section-name">Projects</h2>
      <Link className={buttonVariants({ variant: "outline" })} href={`/${workspace}/import`}><IconPlus aria-hidden="true" />Import project</Link>
    </div>
    <ul className="workspace-panel draft-list">
      {drafts.map(draft => <li key={draft.id}><Link href={`/${workspace}/projects/${draft.id}`}>
        <span className="provider-symbol"><IconFolder aria-hidden="true" /></span>
        <div><strong>{draft.name}</strong><small>{draft.repository} · {draft.root}</small></div>
        <span className="draft-label">Draft</span><IconArrowUpRight aria-hidden="true" />
      </Link></li>)}
    </ul>
  </>;
}

export function ProjectDraftOverview({ workspace, id }: { workspace: string; id: string }) {
  const drafts = useProjectDrafts(workspace);
  const project = drafts?.find(item => item.id === id);
  return <div className="repo-import draft-overview">
    <Link className="guide-link" href={`/${workspace}`}><IconArrowLeft aria-hidden="true" />Overview</Link>
    {!drafts ? <DraftOverviewSkeleton /> : !project ?
      <><h1>Draft unavailable</h1><p className="env-note">Project drafts are available in the tab where they were saved.</p></> :
      <>
        <div className="draft-heading"><h1>{project.name}</h1><span className="draft-label">Local draft</span>
          <Link className={buttonVariants({ variant: "outline", className: "edit-draft" })} href={`/${workspace}/import?repository=${project.repositoryId}&draft=${project.id}${project.githubAccountId ? `&account=${encodeURIComponent(project.githubAccountId)}` : ""}`}>Edit setup</Link>
        </div>
        <dl className="workspace-panel draft-facts">
          <div><dt>Git repository</dt><dd><IconBrandGithub />{project.repository}</dd></div>
          <div><dt>Branch</dt><dd><IconGitBranch />{project.branch}</dd></div>
          <div><dt>Root directory</dt><dd><code>{project.root}</code></dd></div>
          <div><dt>Environment variables</dt><dd>{project.variableNames.length ? project.variableNames.map(name => <code key={name}>{name}</code>) : "None"}</dd></div>
        </dl>
        <h2 className="section-name">Deployments</h2>
        <div className="workspace-panel deployment-empty"><IconHistory aria-hidden="true" /><div><h3>No deployments yet</h3></div></div>
      </>}
  </div>;
}
