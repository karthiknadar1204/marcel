import { IconArrowRight, IconArrowUpRight } from "@tabler/icons-react";
import Image from "next/image";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Wordmark } from "./wordmark";

const workflow = [
  { title: "Connect", description: "Choose a GitHub repository." },
  { title: "Build", description: "Compile your project for the web." },
  { title: "Deploy", description: "Publish your site at a public URL." },
];

export default function Home() {
  return (
    <div className="page-shell">
      <header className="site-header">
        <Wordmark />
        <Link href="/login" className={cn(buttonVariants({ variant: "outline" }), "h-11 min-w-20 rounded-md")}>
          Sign in
        </Link>
      </header>
      <main>
        <section className="hero" aria-labelledby="hero-title">
          <div className="hero-copy">
            <h1 id="hero-title">
              From push<br />to production.
            </h1>
            <p className="hero-description">
              A deployment platform for turning your GitHub repositories into live websites.
            </p>
            <div className="hero-actions">
              <Link href="/login" className={cn(buttonVariants({ size: "lg" }), "h-[46px] gap-5 rounded-md px-5")}>
                Sign in <IconArrowRight aria-hidden="true" />
              </Link>
              <a
                className={buttonVariants({ variant: "link", className: "source-link" })}
                href="https://github.com/karthiknadar1204/marcel"
              >
                View source <IconArrowUpRight aria-hidden="true" />
              </a>
            </div>
          </div>
          <Image
            className="hero-globe"
            src="/deployment-globe.webp"
            alt=""
            width={1220}
            height={1048}
            preload
            unoptimized
          />
        </section>
        <ol className="workflow" aria-label="Deployment workflow">
          {workflow.map(({ title, description }) => (
            <li key={title}>
              <div className="workflow-heading">{title}</div>
              <p>{description}</p>
            </li>
          ))}
        </ol>
      </main>
    </div>
  );
}
