"use client";

import { useEffect, useEffectEvent, useMemo, useRef, type KeyboardEvent, type ReactNode } from "react";
import { IconArrowUpRight, IconBookmarkFilled, IconMap, IconSearch } from "@tabler/icons-react";
import { isPick } from "@/lib/world/directory";
import { neighbourhoods } from "@/lib/world/layout";
import { areaForSlot, domain } from "@/lib/world/weekly";
import { explore, filters } from "@/lib/world/discovery";
import type { Studio } from "@/lib/world/types";
import type { DiscoverySearch } from "./use-discovery";
import { StudioIcon } from "./studio-icon";
import { ProjectDetails } from "./project-details";
import "@/styles/world-discovery.css";

type Props = {
  studios: Studio[];
  saved: string[];
  search: DiscoverySearch;
  open?: (studio: Studio) => void;
  controls: (studio: Studio) => ReactNode;
  present?: (studio: Studio) => void;
  showMap?: () => void;
  navigate?: (slug: string, opening: boolean) => void;
};

export function Discovery({ studios, saved, open, controls, search, showMap, present, navigate }: Props) {
  const { query, area, filter, card } = search;
  const list = useMemo(() => explore(studios, query, filter, area, saved), [studios, query, filter, area, saved]);
  const index = list.findIndex(s => s.slug === card);
  const studio = list[index];
  const grid = useRef<HTMLDivElement>(null);
  const last = useRef("");
  const missing = card && !studio && !explore(studios, "", "All", "", []).some(s => s.slug === card);
  const filtered = query || area || filter !== "All";

  function select(next?: Studio) {
    search.setCard(next?.slug ?? "");
    navigate?.(next?.slug ?? "", !studio && !!next);
  }

  function step(direction: number) {
    if (list.length > 1) select(list[(index + direction + list.length) % list.length]);
  }

  const keys = useEffectEvent((event: globalThis.KeyboardEvent) => {
    if (!studio || event.ctrlKey || event.metaKey || event.altKey || event.isComposing || event.defaultPrevented) return;
    if (event.target instanceof HTMLElement && event.target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.key === "Escape" && navigate) select();
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    step(event.key === "ArrowLeft" ? -1 : 1);
  });

  useEffect(() => {
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  }, []);

  useEffect(() => {
    if (studio) {
      last.current = studio.slug;
      return;
    }
    if (!last.current) return;
    const previous = Array.from(grid.current?.querySelectorAll("button") ?? []).find(item => item.dataset.slug === last.current);
    previous?.focus();
    last.current = "";
  }, [studio]);

  function searchKeys(event: KeyboardEvent) {
    if (!list.length || event.nativeEvent.isComposing) return;
    if (event.key === "Enter") select(list[0]);
    else if (event.key === "ArrowDown") grid.current?.querySelector("button")?.focus();
    else return;
    event.preventDefault();
  }

  if (studio) {
    return <ProjectDetails studio={studio} index={index} count={list.length} step={step} back={() => select()}
      controls={controls(studio)} open={open} present={present} showMap={showMap} />;
  }

  return <section className="mw-discovery">
    {missing && <p role="status">This project has left the directory. Browse this week’s studios.</p>}
    <div className="mw-dir-filters">
      <label className="mw-search">
        <IconSearch size={18}/>
        <input type="search" aria-label="Search project cards" placeholder="Project, maker, tag or #plot" value={query}
          onKeyDown={searchKeys} onChange={e => search.setQuery(e.target.value)} />
      </label>
      <select aria-label="District" value={area} onChange={e => search.setArea(e.target.value)}>
        <option value="">All districts</option>
        {neighbourhoods.map(n => <option value={n.id} key={n.id}>{n.name}</option>)}
      </select>
      {showMap && <button className="mw-secondary" onClick={showMap}><IconMap size={17}/> Map</button>}
    </div>
    <div className="mw-dir-tabs">
      {filters.map(f => <button key={f} aria-pressed={f === filter} onClick={() => search.setFilter(f)}>{f}</button>)}
      <small aria-live="polite">{list.length} {list.length === 1 ? "project" : "projects"}</small>
    </div>
    <div className="mw-project-grid" ref={grid}>
      {list.map(s => <button key={s.slug} data-slug={s.slug} className="mw-project-card" onClick={() => select(s)}>
        <span className="mw-project-caption">
          <StudioIcon studio={s}/>
          <strong>{s.name}<small>{s.guide?.maker || domain(s.url)}</small></strong>
          {saved.includes(s.slug) && <IconBookmarkFilled aria-label="Saved" size={17}/>}
        </span>
        <span>{filter === "Looking for help" ? s.guide?.lookingFor : s.description || s.guide?.update || domain(s.url)}</span>
        <small>
          <i style={{backgroundColor: areaForSlot(s.slot)?.color}}/>
          #{s.slot + 1} · {areaForSlot(s.slot)?.name}
          <b>{isPick(s) ? "City pick" : "↑ " + (s.votes ?? 0)}</b>
        </small>
      </button>)}
    </div>
    {!list.length && <div className="mw-dir-empty">
      <strong>{filter === "Saved" && !saved.length ? "No saved projects yet" : "No matching projects"}</strong>
      <p>{filter === "Saved" && !saved.length ? "Open a project and use the bookmark to save it here."
        : "Try a different project name, tag or studio number."}</p>
      {filtered && <button className="mw-secondary" onClick={search.reset}>Reset filters</button>}
    </div>}
    {open && <a className="mw-discovery-link" href="/world/discover" target="_blank" rel="noopener">Open directory in a new tab <IconArrowUpRight size={16}/></a>}
  </section>;
}
