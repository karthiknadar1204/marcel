import { IconGitBranch, IconWorld } from "@tabler/icons-react";
import Link from "next/link";
import { DomainLink } from "@/components/deployments/domain-link";
import { AddDomain } from "@/components/domains/add-domain";
import { DomainRow } from "@/components/domains/domain-row";
import { getDomains } from "@/lib/api/projects";

export const metadata = { title: "Domains | Marcel" };

export default async function Domains({ params }: PageProps<"/[workspaceSlug]/projects/[projectId]/domains">) {
  const { workspaceSlug, projectId } = await params;
  const result = await getDomains(projectId);
  if (!result) return <p role="alert">Couldn’t load domains. Refresh to try again.</p>;
  const { production, branches, custom } = result;
  const primary = custom.find(domain => domain.primary && domain.active)?.hostname;
  const path = `/${workspaceSlug}/projects/${projectId}/deployments/`;
  return <div className="project-settings">
    <div className="domain-heading"><h1>Domains</h1><AddDomain workspace={workspaceSlug} projectId={projectId} /></div>
    <h2>Custom domains</h2>
    {custom.length ? custom.map(domain => <DomainRow key={domain.id} workspace={workspaceSlug} projectId={projectId}
      domain={domain} primary={primary} productionReady={result.productionReady} />) : <div className="workspace-panel domain-list">
      <p>Connect a domain you own to production. Marcel manages HTTPS and keeps the domain on your live release.</p>
    </div>}
    <h2>Production</h2>
    <div className="workspace-panel domain-list">
      {production.current ? <div><IconWorld /><DomainLink url={production.generatedUrl} />
        <Link href={path + production.current.id}><span className="production-live">Live</span></Link>
      </div> : <p>No production deployment yet.</p>}
    </div>
    <h2>Branch previews</h2>
    <div className="workspace-panel domain-list">
      {branches.length ? branches.map(row => <div key={row.branch}>
        <IconGitBranch /><DomainLink url={row.url} /><Link href={path + row.deploymentId}>{row.branch}</Link>
      </div>) : <p>Branch domains appear after a successful preview deployment.</p>}
    </div>
  </div>;
}
