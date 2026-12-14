import type { Metadata } from "next";
import { Suspense } from "react";
import "./workspace.css";

export const metadata: Metadata = { title: "Workspace overview | Marcel", robots: { index: false } };

export default function WorkspaceLayout({ children }: LayoutProps<"/[workspaceSlug]">) {
  return (
    <Suspense fallback={<main className="workspace-loading" role="status">Opening workspace…</main>}>
      {children}
    </Suspense>
  );
}
