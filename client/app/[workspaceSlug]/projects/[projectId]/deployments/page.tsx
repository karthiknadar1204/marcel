import { IconArrowLeft, IconHistory } from "@tabler/icons-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import type { ProjectHistory, Release } from "@/lib/projects";
import { getHistory, requireWorkspaceUser } from "@/lib/session";
import { SessionUnavailable } from "@/app/session-unavailable";
import { DeploymentTime, RecentDeployments } from "../../../deployment-summary";
import { Workspace } from "../../../workspace";
import { HistorySkeleton } from "../../../workspace-skeletons";
import { ProductionPanel } from "../production";
import { ReleaseAction } from "../release-action";

export const metadata: Metadata = { title: "Deployments | Marcel" };

export default async function DeploymentsPage({ params, searchParams }: PageProps<"/[workspaceSlug]/projects/[projectId]/deployments">) {
  const { workspaceSlug, projectId } = await params;
  const user = await requireWorkspaceUser(workspaceSlug, "/login");
  if (!user) return <SessionUnavailable />;
  const query = await searchParams;
  const view = query.view === "releases" ? "releases" : "deployments";
  const requested = Number(query.page);
  const page = Number.isInteger(requested) && requested > 0 && requested <= 100000 ? requested : 1;

  return <Workspace user={user}>
    <div className="repo-import">
      <Suspense key={`${projectId}-${view}-${page}`} fallback={<HistorySkeleton />}>
        <History workspace={workspaceSlug} projectId={projectId} view={view} page={page} />
      </Suspense>
    </div>
  </Workspace>;
}

const actions: Record<Release["action"], string> = {
  deploy: "Deployed to production",
  promote: "Promoted to production",
  rollback: "Rolled back production",
  resume: "Resumed automatic updates",
};

type Props = { workspace: string; projectId: string; view: ProjectHistory["view"]; page: number };

async function History({ workspace, projectId, view, page }: Props) {
  const path = `/${workspace}/projects/${projectId}`;
  const list = path + "/deployments";
  const pageUrl = (number: number) => `${list}?view=${view}&page=${number}`;
  const result = await getHistory(projectId, view, page);
  if (!result) return <p role="alert" className="repo-notice">Couldn’t load history. <a href={pageUrl(page)}>Try again</a></p>;
  const { production } = result;
  const currentId = production.current?.id;
  return <>
    <Link className="guide-link" href={path}><IconArrowLeft aria-hidden="true" />{result.project.name}</Link>
    <h1>Deployments</h1>
    <ProductionPanel workspace={workspace} projectId={projectId} production={production} />
    <nav className="history-tabs" aria-label="Deployment history">
      <Link href={list} aria-current={view === "deployments" ? "page" : undefined}>All deployments</Link>
      <Link href={list + "?view=releases"} aria-current={view === "releases" ? "page" : undefined}>Production history</Link>
    </nav>
    {result.view === "deployments"
      ? <RecentDeployments path={path} deployments={result.items} currentId={currentId} />
      : result.items.length ? <ol className="workspace-panel release-list">
        {result.items.map((item, index) => <li key={item.revision}>
          <div className="release-entry">
            <strong>{actions[item.action]}</strong>
            <Link className="production-commit" href={list + "/" + item.deploymentId}>
              <code>{item.commitSha.slice(0, 7)}</code><span>{item.commitMessage}</span>
            </Link>
            <span>{item.actor} · <DeploymentTime createdAt={item.createdAt} /></span>
            <div className="release-route">
              {item.previousId && item.previousId !== item.deploymentId && <>
                <Link href={list + "/" + item.previousId}><code>{item.previousId.slice(0, 8)}</code></Link> →{" "}
              </>}
              <Link href={list + "/" + item.deploymentId}><code>{item.deploymentId.slice(0, 8)}</code></Link>
              {!item.autoAssign && " · Automatic updates paused"}
            </div>
          </div>
          {page === 1 && index === 0 && item.deploymentId === currentId && <span className="production-live">Live</span>}
          {item.action !== "resume" && item.deploymentId !== currentId &&
            <ReleaseAction key={production.revision} workspace={workspace} projectId={projectId} production={production}
              action="rollback" target={{ id: item.deploymentId, commitSha: item.commitSha }} rebuild={false} />}
        </li>)}
      </ol> : <div className="workspace-panel deployment-empty">
        <IconHistory aria-hidden="true" /><h3>{page === 1 ? "No production releases yet" : "No older releases"}</h3>
      </div>}
    {(page > 1 || result.hasMore) && <nav className="project-pagination" aria-label="History pages">
      {page > 1 && <Link className="guide-link" href={pageUrl(result.items.length ? page - 1 : 1)}>Newer</Link>}
      {result.hasMore && <Link className="guide-link" href={pageUrl(page + 1)}>Older</Link>}
    </nav>}
  </>;
}
