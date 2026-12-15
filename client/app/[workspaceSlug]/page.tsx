import { SessionUnavailable } from "@/components/auth/session-unavailable";
import { Workspace } from "@/components/workspace/workspace";
import { requireWorkspaceUser } from "@/lib/api/session";
import { listQuery } from "@/lib/list-query";
import { WorkspaceOverview } from "@/views/workspace-overview";

export default async function Overview({ params, searchParams }: PageProps<"/[workspaceSlug]">) {
  const user = await requireWorkspaceUser((await params).workspaceSlug, "/login");
  if (!user) return <SessionUnavailable />;
  const query = listQuery(await searchParams, "projects");
  return <Workspace user={user}>
    <WorkspaceOverview workspace={user.workspaceSlug} query={query.toString()} />
  </Workspace>;
}
