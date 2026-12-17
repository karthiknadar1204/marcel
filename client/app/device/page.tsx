import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Wordmark } from "@/components/wordmark";
import { SessionUnavailable } from "@/components/auth/session-unavailable";
import { getSession } from "@/lib/api/session";
import { DeviceApproval } from "./device-approval";
import "@/styles/auth.css";

export const metadata: Metadata = { title: "Connect CLI | Marcel", robots: { index: false } };

export default async function Device() {
  const session = await getSession();
  if (session === "unavailable") return <SessionUnavailable />;
  if (!session) redirect("/login?next=device");
  return (
    <div className="account-shell">
      <header className="account-header"><Wordmark /><span className="auth-note">{session.user.email}</span></header>
      <main className="login-center">
        <DeviceApproval workspace={session.user.workspaceSlug} />
      </main>
    </div>
  );
}
