import { IconWorld } from "@tabler/icons-react";
import Link from "next/link";
import type { WorkspaceUser } from "@/lib/api/session";
import { Wordmark } from "@/components/wordmark";
import { AccountMenu } from "./account-menu";
import { ProjectDrawer, ProjectNavigation } from "./project-navigation";
import { ProjectSwitcher } from "./project-switcher";

type Props = {
  children: React.ReactNode;
  user: WorkspaceUser;
  project?: { id: string; name: string; framework: string | null; releases: { id: string; label: string }[] };
};

export function Workspace({ children, user, project }: Props) {
  const name = user.name.trim();
  const workspaceName = name ? `${name}’s workspace` : "Personal workspace";

  return (
    <div className={project ? "workspace project-workspace" : "workspace"}>
      <a className="workspace-skip" href="#workspace-main">Skip to content</a>
      <header className="workspace-top">
        <div className="workspace-width workspace-top-inner">
          <div className="workspace-identity">
            {project && <ProjectDrawer workspace={user.workspaceSlug} id={project.id} />}
            <Wordmark />
            <span className="workspace-divider" aria-hidden="true" />
            <Link href={`/${user.workspaceSlug}`} className="workspace-home"><span>{workspaceName}</span></Link>
            {project && <>
              <span className="workspace-divider" aria-hidden="true" />
              <ProjectSwitcher workspace={user.workspaceSlug} {...project} />
            </>}
          </div>
          <div className="workspace-tools">
            <Link className="world-entry" href={project ? "/world?project=" + project.id : "/world"} prefetch={false} aria-label="Marcel World">
              <IconWorld size={17} /><span>World</span>
            </Link>
            <AccountMenu workspace={user.workspaceSlug} name={user.name} email={user.email} />
          </div>
        </div>
      </header>
      <div className={project ? "project-layout" : "workspace-width"}>
        {project && <ProjectNavigation workspace={user.workspaceSlug} id={project.id} releases={project.releases} />}
        <main id="workspace-main" className="workspace-main">{children}</main>
      </div>
    </div>
  );
}
