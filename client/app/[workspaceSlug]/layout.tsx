import type { Metadata } from "next";
import "./workspace.css";

export const metadata: Metadata = { title: "Workspace overview | Marcel", robots: { index: false } };

export default function WorkspaceLayout({ children }: LayoutProps<"/[workspaceSlug]">) {
  return children;
}
