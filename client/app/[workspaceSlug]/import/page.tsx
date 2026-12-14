import { IconArrowLeft, IconBrandGithub } from "@tabler/icons-react";
import type { Metadata } from "next";
import Link from "next/link";
import { requireWorkspaceUser } from "@/lib/session";
import { Workspace } from "../workspace";

export const metadata: Metadata = { title: "Import a repository | Marcel" };

export default async function ImportProject({ params }: PageProps<"/[workspaceSlug]/import">) {
  const user = await requireWorkspaceUser((await params).workspaceSlug, "/login?next=import");
  return (
    <Workspace user={user}>
      <div className="repo-import">
        <Link className="guide-link" href={`/${user.workspaceSlug}`}><IconArrowLeft aria-hidden="true" /> Overview</Link>
        <h1>Import a repository</h1>
        <section className="workspace-panel import-source">
          <span className="provider-symbol"><IconBrandGithub aria-hidden="true" /></span>
          <div><h2>GitHub</h2><p>Repository imports are coming soon.</p></div>
        </section>
      </div>
    </Workspace>
  );
}
