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
  return <LoadingRegion label="Loading projects">
    <div className="project-grid">{[0, 1, 2].map(i => <div key={i} className="workspace-panel sk-project">
      <Skeleton className="sk-icon" /><div className="sk-stack"><Skeleton className="sk-name" /><Skeleton className="sk-branch" /></div>
      <Skeleton className="col-span-2 h-3 w-4/5" />
    </div>)}</div>
  </LoadingRegion>;
}

function ReleaseSkeleton() {
  return <div className="workspace-panel release-panel">
    <header><Skeleton className="sk-name" /><Skeleton className="sk-action" /></header>
    <div className="release-body">
      <Skeleton className="aspect-[8/5] w-full" />
      <div className="grid gap-4">
        <Skeleton className="sk-name" /><Skeleton className="sk-branch" />
        <Skeleton className="sk-label" /><Skeleton className="h-3 w-3/4" />
      </div>
    </div>
  </div>;
}

function RowSkeletons() {
  return <div className="workspace-panel divide-y">
    {[0, 1, 2, 3, 4].map(row => <div key={row} className="flex h-[54px] items-center justify-between gap-4 px-4">
      <Skeleton className="h-3 w-1/3" /><Skeleton className="sk-label" />
      <Skeleton className="sk-branch" /><Skeleton className="sk-label" />
    </div>)}
  </div>;
}

export function HistorySkeleton() {
  return <LoadingRegion label="Loading deployment history">
    <h1>Deployments</h1>
    <div className="history-tabs py-4"><Skeleton className="sk-name" /></div>
    <Skeleton className="sk-input" /><RowSkeletons />
  </LoadingRegion>;
}

export function ProjectOverviewSkeleton() {
  return <LoadingRegion label="Loading project">
    <ReleaseSkeleton />
    <div className="overview-insights">
      {[1, 2, 3].map(key => <Skeleton key={key} className="h-56 w-full" />)}
    </div>
    <div className="production-line"><Skeleton className="sk-name" /></div>
    <RowSkeletons />
  </LoadingRegion>;
}

export function DeploymentSkeleton() {
  return <LoadingRegion label="Loading deployment">
    <div className="guide-link"><Skeleton className="sk-name" /></div>
    <ReleaseSkeleton />
    <Skeleton className="mb-3 h-14 w-full" /><Skeleton className="h-14 w-full" />
  </LoadingRegion>;
}
