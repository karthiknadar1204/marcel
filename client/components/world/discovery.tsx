"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { IconArrowLeft, IconArrowRight, IconArrowUpRight, IconSearch } from "@tabler/icons-react";
import { directory, directoryData, isPick, record } from "@/lib/world/directory";
import { neighbourhoods } from "@/lib/world/layout";
import { areaForSlot, domain } from "@/lib/world/weekly";
import { explore, filters, type Filter } from "@/lib/world/discovery";
import { visitorId } from "@/lib/world/progress";
import type { Studio } from "@/lib/world/types";
import { Guide } from "./studio-guide";
import { StudioIcon } from "./studio-icon";
import "@/styles/world-discovery.css";

type Props = {
  studios: Studio[];
  saved: string[];
  target: string;
  open?: (studio: Studio) => void;
  controls?: (studio: Studio) => ReactNode;
};

export function Discovery({ studios, target, saved, open, controls }: Props) {
  const [query, setQuery] = useState("");
  const [area, setArea] = useState("");
  const [filter, setFilter] = useState<Filter>("All");
  const [slug, setSlug] = useState(target);
  const [copied, setCopied] = useState("");
  const list = useMemo(() => explore(studios, query, filter, area, saved), [studios, query, filter, area, saved]);
  const index = list.findIndex(s => s.slug === slug);
  const studio = list[index];
  function select(next?: Studio) {
    setSlug(next?.slug ?? "");
    setCopied("");
    if (!open) history.replaceState(history.state, "", next ? "/world/discover/" + next.slug : "/world/discover");
  }
  if (studio) {
    const path = "/world/discover/" + studio.slug;
    return <article className="mw-project-page">
      <nav>
        <button onClick={() => select()}><IconArrowLeft size={17} /> Projects</button>
        <span>{index + 1} / {list.length}</span>
        <button aria-label="Previous card" disabled={list.length < 2} onClick={() => select(list[(index - 1 + list.length) % list.length])}><IconArrowLeft size={17}/></button>
        <button aria-label="Next card" disabled={list.length < 2} onClick={() => select(list[(index + 1) % list.length])}><IconArrowRight size={17}/></button>
      </nav>
      <div className="mw-project-identity" style={{ borderColor: studio.color }}>
        <StudioIcon studio={studio}/>
        <div>
          <small>{areaForSlot(studio.slot)?.name} · {isPick(studio) ? "City pick" : "Studio " + (studio.slot + 1)}</small>
          <h2>{studio.name}</h2>
          <span>{domain(studio.url)}</span>
        </div>
      </div>
      {studio.description && <p>{studio.description}</p>}
      <Guide value={studio.guide} />
      {!isPick(studio) && <div className="mw-project-stats">
        <span>{studio.visits} {studio.visits === 1 ? "visitor" : "visitors"}</span>
        <span>{studio.clicks} {studio.clicks === 1 ? "click" : "clicks"}</span>
        <span>{studio.votes ?? 0} {studio.votes === 1 ? "vote" : "votes"}</span>
      </div>}
      <div className="mw-project-actions">
        {open ? <button className="mw-primary" onClick={() => open(studio)}>Enter studio</button>
          : <a className="mw-primary" href={"/world/" + studio.slug}>Find in world</a>}
        <a className="mw-secondary" href={studio.url} target="_blank" rel="noopener noreferrer ugc"
          onClick={() => void record(studio, visitorId(), "click").catch(() => {})}>
          Visit website <IconArrowUpRight size={16}/>
        </a>
        {controls?.(studio)}
      </div>
      <button className="mw-discovery-link" onClick={async () => {
        try {
          await navigator.clipboard.writeText(location.origin + path);
          setCopied("Project link copied");
        } catch { setCopied(location.origin + path); }
      }}>{copied || "Copy public project link"}</button>
    </article>;
  }
  return <section className="mw-discovery">
    {slug && <p role="status">This project has left the directory. Browse this week’s studios.</p>}
    <div className="mw-dir-filters">
      <label className="mw-search">
        <IconSearch size={17}/>
        <input type="search" aria-label="Search project cards" placeholder="Search projects, builders or tags" value={query}
          onChange={e => setQuery(e.target.value)} />
      </label>
      <select aria-label="District" value={area} onChange={e => setArea(e.target.value)}>
        <option value="">All districts</option>
        {neighbourhoods.map(n => <option value={n.id} key={n.id}>{n.name}</option>)}
      </select>
    </div>
    <div className="mw-dir-tabs">
      {filters.map(f => (open || f !== "Saved") && <button key={f} aria-pressed={f === filter} onClick={() => setFilter(f)}>{f}</button>)}
    </div>
    <div className="mw-project-grid">
      {list.map(s => <button key={s.slug} className="mw-project-card" onClick={() => select(s)}>
        <span className="mw-project-caption"><StudioIcon studio={s}/><strong>{s.name}<small>{s.guide?.maker || domain(s.url)}</small></strong></span>
        <span>{s.description || domain(s.url)}</span>
        <small><i style={{backgroundColor: areaForSlot(s.slot)?.color}}/>{areaForSlot(s.slot)?.name} <b>{isPick(s) ? "City pick" : "↑ " + (s.votes ?? 0)}</b></small>
      </button>)}
    </div>
    {!list.length && <p role="status">{filter === "Saved" ? "No saved projects here yet." : "No matching projects."}{" "}
      <button className="mw-discovery-link" onClick={() => { setQuery(""); setArea(""); setFilter("All"); }}>Reset filters</button></p>}
    {open && <a className="mw-discovery-link" href="/world/discover" target="_blank" rel="noopener">Open directory in a new tab <IconArrowUpRight size={16}/></a>}
  </section>;
}

export function PublicDirectory({ target }: { target: string }) {
  const [items, setItems] = useState<Studio[]>();
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    let active = true;
    directoryData().then(world => {
      if (active) setItems(directory(world.studios, null));
    }).catch(() => { if (active) setOffline(true); });
    return () => { active = false; };
  }, []);
  return <main className="mw mw-public">
    <div>
      <header><Link href="/world"><span className="marcel-mark"/> Marcel World</Link><Link href="/world" className="mw-primary">Explore city <IconArrowRight size={18}/></Link></header>
      <h1>Project directory</h1>
      {items ? <Discovery studios={items} saved={[]} target={target}/> : offline ?
        <p>Directory unavailable. <button onClick={() => location.reload()}>Retry</button></p> : <p role="status">Loading studios…</p>}
    </div>
  </main>;
}
