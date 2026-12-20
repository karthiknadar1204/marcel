import { IconPlus } from "@tabler/icons-react";
import Link from "next/link";
import { Suspense } from "react";
import { buttonVariants } from "@/components/ui/button";
import { ProjectListSkeleton } from "@/components/workspace/workspace-skeletons";
import { WorkspaceProjects } from "@/components/projects/projects-list";
import { ListTools } from "@/components/workspace/list-tools";

export function WorkspaceOverview({ workspace, query }: { workspace: string; query: string }) {
  return <>
    <div className="workspace-titlebar">
      <h1>Projects</h1>
      <Link className={buttonVariants({ size: "lg" })} href={`/${workspace}/import`}><IconPlus />Import project</Link>
    </div>
    <ListTools kind="projects" query={query} workspace={workspace} />
    <Suspense key={query} fallback={<ProjectListSkeleton />}>
      <WorkspaceProjects workspace={workspace} query={query} />
    </Suspense>
  </>;
}
