import { IconArrowLeft } from "@tabler/icons-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireWorkspaceUser } from "@/lib/api/session";
import { SessionUnavailable } from "@/components/auth/session-unavailable";
import { Workspace } from "@/components/workspace/workspace";
import { ProjectSetupSkeleton, RepositoryPickerSkeleton } from "@/components/workspace/workspace-skeletons";
import { GitHubSource } from "@/views/import-source";

export const metadata: Metadata = { title: "New project | Marcel" };

function connectionError(error: string | string[]) {
  if (error === "account_already_linked_to_different_user") return "This GitHub account is already connected to another workspace.";
  if (error === "github_access") return "Marcel couldn’t check repository access. Try Manage GitHub access again.";
  return "GitHub authorization didn’t finish. You can try again.";
}

export default async function ImportProject({ params, searchParams }: PageProps<"/[workspaceSlug]/import">) {
  const user = await requireWorkspaceUser((await params).workspaceSlug, "/login?next=import");
  if (!user) return <SessionUnavailable />;
  const { error, account, repository } = await searchParams;
  const requestedAccount = typeof account === "string" ? account : undefined;

  return (
    <Workspace user={user}>
      <div className="repo-import">
        <Link className="guide-link" href={`/${user.workspaceSlug}`}><IconArrowLeft aria-hidden="true" /> Overview</Link>
        <h1>New project</h1>
        {error && <p role="alert" className="repo-notice">{connectionError(error)}</p>}
        <Suspense key={requestedAccount ?? "default"} fallback={repository ? <ProjectSetupSkeleton /> : <RepositoryPickerSkeleton />}>
          <GitHubSource workspace={user.workspaceSlug} account={requestedAccount} />
        </Suspense>
      </div>
    </Workspace>
  );
}
