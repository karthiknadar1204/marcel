import { IconHistory } from "@tabler/icons-react";
import Link from "next/link";
import type { Release } from "@/types/projects";
import { getHistory } from "@/lib/api/projects";
import { DeploymentTime, RecentDeployments } from "@/components/deployments/deployment-summary";
import { ListTools } from "@/components/workspace/list-tools";
import { pageLink } from "@/lib/list-query";
import { ReleaseAction } from "@/components/deployments/release-action";

const actions: Record<Release["action"], string> = {
  deploy: "Deployed to production",
  promote: "Promoted to production",
  rollback: "Rolled back production",
  resume: "Resumed automatic updates",
};

type Props = { workspace: string; projectId: string; query: string };

export async function DeploymentHistory({ workspace, projectId, query }: Props) {
  const path = `/${workspace}/projects/${projectId}`;
  const list = path + "/deployments";
  const params = new URLSearchParams(query);
  const page = Number(params.get("page") ?? 1);
  const pageUrl = (number: number) => pageLink(list, query, number);
  const result = await getHistory(projectId, query);
  if (!result) return <p role="alert" className="repo-notice">Couldn’t load history. <a href={pageUrl(page)}>Try again</a></p>;
  const { production, view } = result;
  const currentId = production.current?.id;
  return <>
    <h1>Deployments</h1>
    <nav className="history-tabs" aria-label="Deployment history">
      <Link href={list} aria-current={view === "deployments" ? "page" : undefined}>All deployments</Link>
      <Link href={list + "?view=releases"} aria-current={view === "releases" ? "page" : undefined}>Production history</Link>
    </nav>
    {result.view === "deployments"
      ? <>
        <ListTools kind="deployments" query={query} />
        {result.items.length === 0 && query ? <div className="workspace-panel clear-results">
          <h2>No matching deployments</h2><Link href={list}>Show all deployments</Link>
        </div> : <RecentDeployments path={path} deployments={result.items} currentId={currentId} />}
      </>
      : result.items.length ? <ol className="workspace-panel release-list">
        {result.items.map((item, index) => <li key={item.revision}>
          <div className="release-entry">
            <strong>{actions[item.action]}</strong>
            <Link className="production-commit" href={list + "/" + item.deploymentId}>
              <code>{item.commitSha.slice(0, 7)}</code><span>{item.commitMessage}</span>
            </Link>
            <span>{item.actor}{item.reason && " · " + item.reason} · <DeploymentTime createdAt={item.createdAt} /></span>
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
