import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";

function LoadingRegion({ label, children }: { label: string; children: ReactNode }) {
  return <div role="status"><span className="sr-only">{label}</span><div aria-hidden="true">{children}</div></div>;
}

export function RepositoryFieldsSkeleton() {
  return <LoadingRegion label="Loading GitHub repositories">
    <div className="picker-tools">
      <div className="picker-field picker-owner"><Skeleton className="sk-label" /><Skeleton className="sk-control" /></div>
      <div className="picker-field"><Skeleton className="sk-label" /><Skeleton className="sk-control" /></div>
    </div>
    <div className="picker-footer"><Skeleton className="sk-name" /></div>
  </LoadingRegion>;
}

export function RepositoryPickerSkeleton() {
  return <section className="workspace-panel repo-panel">
    <header className="picker-heading" aria-hidden="true"><Skeleton className="sk-icon" /><h2>Import Git repository</h2><div className="picker-account"><Skeleton className="sk-account" /></div></header>
    <RepositoryFieldsSkeleton />
  </section>;
}

export function ProjectSetupSkeleton() {
  return <LoadingRegion label="Loading project setup"><div className="workspace-panel setup-panel">
    <div className="setup-source"><Skeleton className="sk-icon" /><div className="sk-stack"><Skeleton className="sk-name" /><Skeleton className="sk-branch" /></div><Skeleton className="sk-button" /></div>
    <div className="setup-fields"><Skeleton className="sk-label" /><Skeleton className="sk-input" /><Skeleton className="sk-label" /><Skeleton className="sk-input" /><Skeleton className="sk-name" /></div>
    <div className="setup-env sk-section"><Skeleton className="sk-name" /></div>
    <div className="setup-footer"><Skeleton className="sk-name" /><Skeleton className="sk-action" /></div>
  </div></LoadingRegion>;
}

export function ProjectListSkeleton() {
  return <LoadingRegion label="Loading workspace projects"><div className="projects-title"><h2 className="section-name">Projects</h2></div>
    <div className="workspace-panel sk-project"><Skeleton className="sk-icon" /><div className="sk-stack"><Skeleton className="sk-name" /><Skeleton className="sk-branch" /></div></div>
  </LoadingRegion>;
}

export function ProjectOverviewSkeleton() {
  return <LoadingRegion label="Loading project"><div className="project-heading"><Skeleton className="sk-title" /></div>
    <div className="workspace-panel project-facts">{[0, 1, 2, 3].map(row => <div key={row}><Skeleton className="sk-label" /><Skeleton className="sk-name" /></div>)}</div>
    <h2 className="section-name">Deployments</h2><div className="workspace-panel deployment-empty"><Skeleton className="sk-icon" /><Skeleton className="sk-name" /></div>
  </LoadingRegion>;
}

export function ConnectionSkeleton() {
  return <div className="connection-state" role="status"><span className="sr-only">Checking connection</span><Skeleton aria-hidden="true" className="sk-connection" /></div>;
}
