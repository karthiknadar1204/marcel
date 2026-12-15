import { SessionUnavailable } from "@/components/auth/session-unavailable";
import { Workspace } from "@/components/workspace/workspace";
import { requireWorkspaceUser } from "@/lib/api/session";
import { WorkspaceOverview } from "@/views/workspace-overview";

export default async function Overview({ params, searchParams }: PageProps<"/[workspaceSlug]">) {
  const user = await requireWorkspaceUser((await params).workspaceSlug, "/login");
  if (!user) return <SessionUnavailable />;
  const requested = Number((await searchParams).page);
  const page = Number.isInteger(requested) && requested > 0 && requested <= 100000 ? requested : 1;
  return <Workspace user={user}>
    <WorkspaceOverview workspace={user.workspaceSlug} page={page} />
  </Workspace>;
}
