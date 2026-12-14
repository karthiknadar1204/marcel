import { IconArrowLeft, IconBrandGithub } from "@tabler/icons-react";
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Import a repository | Marcel" };

export default function ImportProject() {
  return (
    <div className="import-page">
      <Link className="account-link" href="/dashboard"><IconArrowLeft aria-hidden="true" /> Projects</Link>
      <h1>Import a repository</h1>
      <div className="import-provider">
        <IconBrandGithub aria-hidden="true" />
        <div><h2>GitHub</h2><p>Repository imports are coming soon.</p></div>
      </div>
    </div>
  );
}
