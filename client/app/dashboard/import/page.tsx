import { IconArrowLeft, IconBrandGithub } from "@tabler/icons-react";
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Import a repository | Marcel" };

export default function ImportProject() {
  return (
    <div className="repo-import">
      <Link className="guide-link" href="/dashboard"><IconArrowLeft aria-hidden="true" /> Overview</Link>
      <h1>Import a repository</h1>
      <section className="workspace-panel import-source">
        <span className="provider-symbol"><IconBrandGithub aria-hidden="true" /></span>
        <div><h2>GitHub</h2><p>Repository imports are coming soon.</p></div>
      </section>
    </div>
  );
}
