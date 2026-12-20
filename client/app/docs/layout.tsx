import { IconBrandGithub } from "@tabler/icons-react";
import Link from "next/link";
import { BlogLink } from "@/components/blog-link";
import { Navigation } from "@/components/docs/navigation";
import { Search } from "@/components/docs/search";
import { Wordmark } from "@/components/wordmark";
import { docsUrl, groups, guides } from "@/lib/docs/catalog";
import { commands } from "@/lib/docs/commands.json";
import "@/styles/docs.css";

const navigation = groups.map(({ name, guides }) => ({
  name, links: guides.map(guide => ({ title: guide.label, href: docsUrl(guide.slug) })),
}));
const guideSearch = guides.map(guide => ({
  href: docsUrl(guide.slug), title: guide.label, keywords: [guide.title, ...guide.sections.map(s => s.title)],
}));
const commandSearch = commands.map(command => ({
  href: docsUrl("commands/" + command.path.replaceAll(" ", "/")), title: "marcel " + command.path,
  keywords: [...command.aliases, ...command.options.map(o => o.flags)],
}));

export default function DocsLayout({ children }: { children: React.ReactNode }) {
  return <div className="docs">
    <a className="docs-skip" href="#docs-main">Skip to content</a>
    <header className="docs-header">
      <div className="docs-width">
        <div className="docs-brand"><Wordmark /><span aria-hidden>/</span><Link href="/docs">Docs</Link></div>
        <Search guides={guideSearch} commands={commandSearch} />
        <nav aria-label="Main navigation">
          <BlogLink />
          <a href="https://github.com/karthiknadar1204/marcel" aria-label="Marcel on GitHub"><IconBrandGithub size={19} /></a>
          <Link href="/dashboard" className="docs-dashboard" prefetch={false}>Dashboard</Link>
        </nav>
      </div>
    </header>
    <div className="docs-width docs-layout">
      <Navigation groups={navigation} />
      {children}
    </div>
  </div>;
}
