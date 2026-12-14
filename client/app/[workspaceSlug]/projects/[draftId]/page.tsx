import type { Metadata } from "next";
import { requireWorkspaceUser } from "@/lib/session";
import { ProjectDraftOverview } from "../../project-drafts";
import { Workspace } from "../../workspace";

export const metadata: Metadata = { title: "Project draft | Marcel" };

export default async function DraftPage({ params }: PageProps<"/[workspaceSlug]/projects/[draftId]">) {
  const { workspaceSlug, draftId } = await params;
  const user = await requireWorkspaceUser(workspaceSlug, "/login");
  return <Workspace user={user}><ProjectDraftOverview workspace={workspaceSlug} id={draftId} /></Workspace>;
}
