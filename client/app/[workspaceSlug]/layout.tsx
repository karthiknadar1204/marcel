import type { Metadata } from "next";
import "@/styles/workspace.css";
import "@/styles/projects.css";

export const metadata: Metadata = { title: "Workspace overview | Marcel", robots: { index: false } };

export default function WorkspaceLayout({ children }: LayoutProps<"/[workspaceSlug]">) {
  return children;
}
