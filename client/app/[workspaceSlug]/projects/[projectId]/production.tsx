import { IconArrowUpRight, IconGitBranch, IconHistory } from "@tabler/icons-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import type { Deployment, Production } from "@/lib/projects";
import { ReleaseAction } from "./release-action";
import { BuildProgress } from "./deployments/[deploymentId]/build-progress";

type Props = { workspace: string; projectId: string; production: Production; deployment?: Deployment };

export function ProductionPanel({ workspace, projectId, production, deployment }: Props) {
  const { current, autoAssign, pendingId, url } = production;
  const path = `/${workspace}/projects/${projectId}/deployments`;
  const live = current && current.id === deployment?.id;
  const target = deployment?.status === "ready" && deployment.previewUrl && !live ? deployment : null;
  const props = { workspace, projectId, production };

  return <section aria-label="Production" className="workspace-panel production-panel">
    <div className="production-line">
      <h2>Production</h2>
      {current && <span className="production-live">{live ? "This deployment is live" : "Live"}</span>}
      <Link href={path + "?view=releases"} className="production-history"><IconHistory aria-hidden="true" />History</Link>
    </div>
    {current ? <>
      <a href={url} className="production-domain" target="_blank" rel="noreferrer">
        <span>{new URL(url).host}</span><IconArrowUpRight aria-hidden="true" />
      </a>
      <Link className="production-commit" href={path + "/" + current.id}>
        <IconGitBranch aria-hidden="true" /><code>{current.commitSha.slice(0, 7)}</code>
        <span>{current.branch} · {current.commitMessage}</span>
      </Link>
    </> : <>
      <span className="production-domain">{new URL(url).host}</span>
      <p>{pendingId ? "Waiting for the first production build." : "Deploy to production or promote a ready preview to go live."}</p>
    </>}
    {pendingId && <Link className="production-pending" href={path + "/" + pendingId}>
      {!deployment || ["ready", "failed", "canceled"].includes(deployment.status)
        ? <BuildProgress label={`Pending production build · ${pendingId.slice(0, 8)}`} />
        : "Pending production build · " + pendingId.slice(0, 8)}
    </Link>}
    <div key={production.revision} className="production-controls">
      <span>{autoAssign ? "Automatic updates on" : "Automatic updates paused"}</span>
      {!autoAssign && <ReleaseAction {...props} action="resume" />}
      {target && <ReleaseAction {...props} target={{ id: target.id, commitSha: target.commitSha }}
        action={target.previouslyLive ? "rollback" : "promote"} rebuild={target.environment === "preview"} />}
      {!deployment && current && <a href={url} className={buttonVariants({ variant: "outline", size: "sm" })}
        target="_blank" rel="noreferrer">Visit <IconArrowUpRight aria-hidden="true" /></a>}
    </div>
  </section>;
}
