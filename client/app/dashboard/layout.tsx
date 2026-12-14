import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getSession } from "@/lib/session";
import { Wordmark } from "../wordmark";
import { SignOut } from "./sign-out";
import "../auth.css";

export const metadata: Metadata = { title: "Projects | Marcel", robots: { index: false } };

async function Workspace({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/login");

  return (
    <div className="account-shell">
      <header className="account-header">
        <Wordmark />
        <div className="workspace-account">
          <span className="account-email">{session.user.email}</span>
          <SignOut />
        </div>
      </header>
      <main className="workspace-main">{children}</main>
    </div>
  );
}

export default function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  return (
    <Suspense fallback={<main className="account-loading" role="status">Opening workspace…</main>}>
      <Workspace>{children}</Workspace>
    </Suspense>
  );
}
