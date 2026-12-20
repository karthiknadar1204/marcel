import { IconArrowLeft, IconArrowRight, IconChevronRight, IconLink } from "@tabler/icons-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Contents } from "@/components/docs/contents";
import { docsUrl, groups, guides, pages } from "@/lib/docs/catalog";
import { reference, version } from "@/lib/docs/reference";

type Props = PageProps<"/docs/[[...slug]]">;

export function generateStaticParams() {
  return pages.map(page => ({ slug: page.slug ? page.slug.split("/") : [] }));
}

async function getGuide(params: Props["params"]) {
  const slug = (await params).slug?.join("/") ?? "";
  return pages.find(page => page.slug === slug) ?? notFound();
}

export async function generateMetadata({ params }: Props) {
  const page = await getGuide(params);
  return { title: page.title + " | Marcel Docs", description: page.description };
}

export default async function DocsPage({ params }: Props) {
  const page = await getGuide(params);
  const index = guides.indexOf(page);
  const previous = index === -1 ? reference : guides[index - 1];
  const next = index === -1 ? undefined : guides[index + 1];
  const group = groups.find(section => section.guides.includes(page));
  return <>
    <main id="docs-main" className="docs-main">
      <div className="docs-path">
        <Link href="/docs">CLI</Link><IconChevronRight size={13} aria-hidden />
        {group ? group.name : <Link href="/docs/commands">Command reference</Link>}
      </div>
      <article>
        <div className="docs-title">
          <h1>{page.title}</h1>
          {!page.slug && <a href="https://www.npmjs.com/package/@karthiknadar1204/marcel-cli" className="docs-version">v{version}</a>}
        </div>
        <p className="docs-intro">{page.description}</p>
        <div className={!page.slug ? "docs-steps" : undefined}>
          {page.sections.map(section => <section key={section.id} aria-labelledby={section.id}>
            <h2 id={section.id}><a href={"#" + section.id}>{section.title}<IconLink size={17} aria-hidden /></a></h2>
            {section.body}
          </section>)}
        </div>
      </article>
      <nav className="docs-pagination" aria-label="Adjacent guides">
        {previous && <Link href={docsUrl(previous.slug)}><IconArrowLeft size={17} /><span><small>Previous</small>{previous.label}</span></Link>}
        {next && <Link href={docsUrl(next.slug)} rel="next"><span><small>Next</small>{next.label}</span><IconArrowRight size={17} /></Link>}
      </nav>
    </main>
    <aside className="docs-rail">
      <Contents key={page.slug} sections={page.sections.map(({ id, title }) => ({ id, title }))} />
      <a href="https://github.com/karthiknadar1204/marcel/issues">Report an issue <IconArrowRight size={14} /></a>
    </aside>
  </>;
}
