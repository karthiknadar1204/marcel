import { IconArrowRight, IconFolder, IconUpload } from "@tabler/icons-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function Projects() {
  return (
    <>
      <h1>Projects</h1>
      <section className="project-empty" aria-labelledby="first-project">
        <div className="upload-symbol"><IconUpload aria-hidden="true" /></div>
        <h2 id="first-project">Your first project</h2>
        <p>Start with a Git repository.</p>
        <div className="import-row">
          <IconFolder aria-hidden="true" />
          <div><h3>Import project</h3><p>Bring a repository into your workspace.</p></div>
          <Link href="/dashboard/import" className={buttonVariants({ className: "workspace-button" })}>
            Import <IconArrowRight aria-hidden="true" />
          </Link>
        </div>
      </section>
    </>
  );
}
