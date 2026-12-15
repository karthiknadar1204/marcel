import Link from "next/link";
import type { WorkspaceUser } from "@/lib/api/session";
import { Wordmark } from "@/components/wordmark";
import { AccountMenu } from "./account-menu";

export function Workspace({ children, user }: { children: React.ReactNode; user: WorkspaceUser }) {
  const name = user.name.trim();
  const workspaceName = name ? `${name}’s workspace` : "Personal workspace";

  return (
    <div className="workspace">
      <a className="workspace-skip" href="#workspace-main">Skip to content</a>
      <header className="workspace-top">
        <div className="workspace-width workspace-top-inner">
          <div className="workspace-identity">
            <Wordmark />
            <span className="workspace-divider" aria-hidden="true" />
            <Link href={`/${user.workspaceSlug}`} className="workspace-home"><span>{workspaceName}</span></Link>
          </div>
          <AccountMenu name={user.name} email={user.email} />
        </div>
      </header>
      <main id="workspace-main" className="workspace-width workspace-main">{children}</main>
    </div>
  );
}
