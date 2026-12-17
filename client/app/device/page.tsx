import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Wordmark } from "@/components/wordmark";
import { SessionUnavailable } from "@/components/auth/session-unavailable";
import { sessionRequest } from "@/lib/api/request";
import { getSession } from "@/lib/api/session";
import { DeviceApproval } from "./device-approval";
import "@/styles/auth.css";

export const metadata: Metadata = { title: "Connect CLI | Marcel", robots: { index: false } };

export default async function Device({ searchParams }: { searchParams: Promise<{ project?: string }> }) {
  const session = await getSession();
  if (session === "unavailable") return <SessionUnavailable />;
  if (!session) redirect("/login?next=device");
  const { project } = await searchParams;
  let target: { id: string; name: string } | undefined;
  if (project !== undefined) {
    if (typeof project !== "string" || !/^[a-f0-9-]{36}$/i.test(project)) notFound();
    const response = await sessionRequest(`/api/projects/${project}`);
    if (!response?.ok) notFound();
    const { id, name } = await response.json();
    target = { id, name };
  }
  return (
    <div className="account-shell">
      <header className="account-header"><Wordmark /><span className="auth-note">{session.user.email}</span></header>
      <main className="login-center">
        <DeviceApproval workspace={session.user.workspaceSlug} project={target} />
      </main>
    </div>
  );
}
