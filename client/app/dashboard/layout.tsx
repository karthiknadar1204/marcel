import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getSession } from "@/lib/session";
import { Wordmark } from "../wordmark";
import { AccountMenu } from "./account-menu";
import "./workspace.css";

export const metadata: Metadata = { title: "Workspace overview | Marcel", robots: { index: false } };

async function Workspace({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/login");
  const name = session.user.name.trim();
  const workspaceName = name ? `${name}’s workspace` : "Personal workspace";

  return (
    <div className="workspace">
      <a className="workspace-skip" href="#workspace-main">Skip to content</a>
      <header className="workspace-top">
        <div className="workspace-width workspace-top-inner">
          <div className="workspace-identity">
            <Wordmark />
            <span className="workspace-divider" aria-hidden="true" />
            <Link href="/dashboard" className="workspace-home"><span>{workspaceName}</span></Link>
          </div>
          <AccountMenu name={session.user.name} email={session.user.email} />
        </div>
      </header>
      <main id="workspace-main" className="workspace-width workspace-main">{children}</main>
    </div>
  );
}

export default function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  return (
    <Suspense fallback={<main className="workspace-loading" role="status">Opening workspace…</main>}>
      <Workspace>{children}</Workspace>
    </Suspense>
  );
}
