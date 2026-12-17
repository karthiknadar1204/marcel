import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Wordmark } from "@/components/wordmark";
import { SessionUnavailable } from "@/components/auth/session-unavailable";
import { getProject } from "@/lib/api/projects";
import { devicePaths } from "@/lib/device-paths";
import { getSession } from "@/lib/api/session";
import { DeviceApproval } from "./device-approval";
import "@/styles/auth.css";

export const metadata: Metadata = { title: "Connect CLI | Marcel", robots: { index: false } };

export default async function Device({ searchParams }: PageProps<"/device">) {
  const [session, params] = await Promise.all([getSession(), searchParams]);
  const { login, projectId, scopes } = devicePaths(params.project, params.scopes);
  if (session === "unavailable") return <SessionUnavailable />;
  if (!session) redirect(login);
  const project = projectId ? await getProject(projectId) : null;
  if (projectId && !project) return <SessionUnavailable />;
  return (
    <div className="account-shell">
      <header className="account-header"><Wordmark /><span className="auth-note">{session.user.email}</span></header>
      <main className="login-center">
        <DeviceApproval scopes={scopes} workspace={session.user.workspaceSlug} project={project ? { id: project.id, name: project.name } : undefined} />
      </main>
    </div>
  );
}
