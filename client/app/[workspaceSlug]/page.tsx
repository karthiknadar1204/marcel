import {
  IconArrowRight, IconBook2, IconBrandGithub, IconCircleCheck, IconGitBranch, IconWorld,
} from "@tabler/icons-react";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { buttonVariants } from "@/components/ui/button";
import { getLinkedProviders, requireWorkspaceUser } from "@/lib/session";
import { SessionUnavailable } from "@/app/session-unavailable";
import { ConnectionSkeleton, ProjectListSkeleton } from "./workspace-skeletons";
import { WorkspaceProjects } from "./projects-list";
import { WorkspaceDeployments } from "./deployment-summary";
import { Workspace } from "./workspace";

async function ProviderConnection({ provider }: { provider: "google" | "github" }) {
  const providers = await getLinkedProviders();
  if (!providers) return <span className="connection-state">Unavailable</span>;
  return providers.includes(provider)
    ? <span className="connection-state is-connected"><IconCircleCheck aria-hidden="true" /> Connected</span>
    : <span className="connection-state">Not connected</span>;
}

export default async function Overview({ params, searchParams }: PageProps<"/[workspaceSlug]">) {
  const user = await requireWorkspaceUser((await params).workspaceSlug, "/login");
  if (!user) return <SessionUnavailable />;
  const requested = Number((await searchParams).page);
  const page = Number.isInteger(requested) && requested > 0 && requested <= 100000 ? requested : 1;
  return (
    <Workspace user={user}>
      <div className="workspace-titlebar">
        <h1>Workspace overview</h1>
        <Link className="guide-link" href="/#workflow"><IconBook2 aria-hidden="true" /> Deployment guide</Link>
      </div>
      <div className="overview-grid">
        <section className="project-section" aria-label="Projects">
          <Suspense key={page} fallback={<ProjectListSkeleton section="projects" />}>
            <WorkspaceProjects workspace={user.workspaceSlug} page={page}>
              <h2 className="section-name" id="projects-title">Projects</h2>
              <div className="first-project workspace-panel">
                <div className="pipeline-diagram" aria-hidden="true">
                  <span className="diagram-node"><IconGitBranch /></span>
                  <span className="diagram-trace" />
                  <span className="diagram-node diagram-core"><span className="marcel-mark" /></span>
                  <span className="diagram-trace" />
                  <span className="diagram-node"><IconWorld /></span>
                </div>
                <div className="first-project-copy">
                  <h3>Start your first project</h3>
                  <p>Choose a Git repository to bring your code into Marcel.</p>
                  <Link className={buttonVariants({ className: "import-action" })} href={`/${user.workspaceSlug}/import`}>
                    Import project <IconArrowRight aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </WorkspaceProjects>
          </Suspense>
        </section>
        <div className="overview-details">
          <section aria-labelledby="connections-title">
            <h2 className="section-name" id="connections-title">Connections</h2>
            <ul className="connection-list workspace-panel">
              <li>
                <span className="provider-symbol"><Image src="/google.svg" width={18} height={18} alt="" /></span>
                <div><h3>Google</h3><p>Account sign-in</p></div>
                <Suspense fallback={<ConnectionSkeleton />}><ProviderConnection provider="google" /></Suspense>
              </li>
              <li>
                <span className="provider-symbol"><IconBrandGithub aria-hidden="true" /></span>
                <div><h3>GitHub</h3><p><Link href={`/${user.workspaceSlug}/import`}>Repository access</Link></p></div>
                <Suspense fallback={<ConnectionSkeleton />}><ProviderConnection provider="github" /></Suspense>
              </li>
            </ul>
          </section>
          <section aria-labelledby="deployments-title">
            <h2 className="section-name" id="deployments-title">Recent deployments</h2>
            <Suspense fallback={<ProjectListSkeleton section="deployments" />}>
              <WorkspaceDeployments workspace={user.workspaceSlug} page={page} />
            </Suspense>
          </section>
        </div>
      </div>
    </Workspace>
  );
}
