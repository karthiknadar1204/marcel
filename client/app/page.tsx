import {
  IconArrowDown,
  IconArrowRight,
  IconArrowUpRight,
  IconGitBranch,
  IconWorld,
} from "@tabler/icons-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { buttonVariants } from "@/components/ui/button";
import { DeploymentExample } from "@/components/landing/deployment-example";
import { BlogLink } from "@/components/blog-link";
import { Wordmark } from "@/components/wordmark";
import { getSession } from "@/lib/api/session";
import "@/styles/landing.css";

const repository = "https://github.com/karthiknadar1204/marcel";

export const metadata: Metadata = {
  verification: { google: process.env.GOOGLE_SITE_VERIFICATION },
};

export default async function Home() {
  const session = await getSession();
  if (session && session !== "unavailable") redirect(`/${session.user.workspaceSlug}`);

  return (
    <div className="landing">
      <a className="skip-to-main" href="#main">Skip to content</a>
      <header className="masthead">
        <div className="landing-width masthead-inner">
          <Wordmark />
          <nav aria-label="Main navigation">
            <a className="nav-workflow" href="#workflow">Workflow</a>
            <Link href="/docs">Docs</Link>
            <BlogLink />
            <a className="nav-workflow" href={repository}>GitHub <IconArrowUpRight aria-hidden="true" /></a>
            <Link href="/login" className={buttonVariants({ variant: "outline", className: "header-sign-in" })}>
              Sign in
            </Link>
          </nav>
        </div>
      </header>
      <main id="main">
        <section className="launch" aria-labelledby="launch-title">
          <div className="launch-intro">
            <h1 id="launch-title">From commit <span>to production.</span></h1>
            <p>Marcel is a deployment platform for bringing your GitHub projects to the web.</p>
            <div className="launch-actions">
              <Link href="/login" className={buttonVariants({ size: "lg", className: "landing-primary" })}>
                Sign in <IconArrowRight aria-hidden="true" />
              </Link>
              <a href="#workflow" className={buttonVariants({ variant: "outline", size: "lg", className: "landing-secondary" })}>
                Explore workflow <IconArrowDown aria-hidden="true" />
              </a>
            </div>
          </div>
          <div className="signal-stage" aria-hidden="true">
            <Image
              className="sculpture"
              src="/marcel-sculpture.webp"
              alt=""
              width={1440}
              height={960}
              sizes="(max-width: 600px) 100vw, 700px"
              preload
            />
            <div className="signal signal-in"><IconGitBranch /><span>git push</span></div>
            <div className="signal signal-out"><IconWorld /><span>Production</span></div>
          </div>
        </section>
        <section id="workflow" className="workflow-section" aria-labelledby="workflow-title">
          <div className="landing-width workflow-layout">
            <div className="workflow-intro">
              <h2 id="workflow-title">Inside a<br /> deployment.</h2>
              <p>Follow a single commit from a GitHub repository to a live website.</p>
            </div>
            <DeploymentExample />
          </div>
        </section>
      </main>
      <footer className="landing-footer">
        <div className="landing-width footer-inner">
          <Wordmark />
          <nav aria-label="Footer">
            <Link href="/privacy">Privacy Policy</Link>
            <Link href="/terms">Terms of Service</Link>
            <a href={repository}>GitHub <IconArrowUpRight aria-hidden="true" /></a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
