import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  IconArrowLeft, IconArrowRight, IconArrowUpRight, IconCheck, IconDoorEnter, IconLink, IconMapPin, IconRoute,
} from "@tabler/icons-react";
import { isPick, record } from "@/lib/world/directory";
import { visitorId } from "@/lib/world/progress";
import { areaForSlot, categoryName, domain } from "@/lib/world/weekly";
import type { Studio } from "@/lib/world/types";
import { StudioIcon } from "./studio-icon";
import { ProjectGuide } from "./studio-guide";

type Props = {
  studio: Studio;
  index: number;
  count: number;
  step: (direction: number) => void;
  back: () => void;
  controls: ReactNode;
  open?: (studio: Studio) => void;
  present?: (studio: Studio) => void;
  showMap?: () => void;
};

function ShareProject({ slug }: { slug: string }) {
  const [message, setMessage] = useState("");
  async function copy() {
    const link = location.origin + "/world/discover/" + encodeURIComponent(slug);
    try {
      await navigator.clipboard.writeText(link);
      setMessage("Project link copied");
    } catch {
      setMessage(link);
    }
  }
  return <button className="mw-discovery-link" onClick={copy} aria-live="polite">
    {message === "Project link copied" ? <IconCheck size={16}/> : <IconLink size={16}/>}
    {message || "Copy public project link"}
  </button>;
}

export function ProjectDetails({ studio, index, count, step, back, controls, open, present, showMap }: Props) {
  const nav = useRef<HTMLElement>(null);
  const area = areaForSlot(studio.slot);
  const pick = isPick(studio);

  useEffect(() => {
    nav.current?.querySelector("button")?.focus({ preventScroll: true });
    nav.current?.closest(".mw-panel, .mw-public")?.scrollTo({ top: 0 });
  }, []);

  return <article className="mw-project-page">
    <nav ref={nav} aria-label="Project navigation">
      <button onClick={back}><IconArrowLeft size={17}/> Projects</button>
      <span aria-live="polite">{index + 1} / {count}</span>
      <button aria-label="Previous card" aria-keyshortcuts="ArrowLeft" title="Previous project (←)"
        disabled={count < 2} onClick={() => step(-1)}><IconArrowLeft size={17}/></button>
      <button aria-label="Next card" aria-keyshortcuts="ArrowRight" title="Next project (→)"
        disabled={count < 2} onClick={() => step(1)}><IconArrowRight size={17}/></button>
    </nav>
    <div className="mw-project-hero" style={{ backgroundColor: studio.color + "10" }}>
      <div className="mw-project-identity" aria-live="polite">
        <StudioIcon studio={studio}/>
        <div>
          <small>{pick ? "City pick" : categoryName(studio.category)}</small>
          <h2>{studio.name}</h2>
          <span>{domain(studio.url)}</span>
        </div>
        <div className="mw-project-controls">{controls}</div>
      </div>
      {studio.description && <p>{studio.description}</p>}
      <div className="mw-project-actions">
        {open ? <button className="mw-primary" onClick={() => open(studio)}><IconDoorEnter size={18}/> Enter studio</button>
          : <a className="mw-primary" href={"/world/" + studio.slug}>Find in world <IconArrowRight size={17}/></a>}
        {present && <button className="mw-secondary" onClick={() => present(studio)}><IconRoute size={17}/> Studio tour</button>}
        <a className="mw-secondary" href={studio.url} target="_blank" rel="noopener noreferrer ugc"
          onClick={() => void record(studio, visitorId(), "click").catch(() => {})}>
          Visit website <IconArrowUpRight size={16}/>
        </a>
      </div>
    </div>
    <ProjectGuide key={studio.slug} studio={studio}/>
    {!pick && <div className="mw-project-stats">
      <span>{studio.visits} {studio.visits === 1 ? "visitor" : "visitors"}</span>
      <span>{studio.clicks} {studio.clicks === 1 ? "click" : "clicks"}</span>
      <span>{studio.votes ?? 0} {studio.votes === 1 ? "vote" : "votes"}</span>
    </div>}
    <footer>
      {showMap ? <button className="mw-discovery-link" onClick={showMap}>
        <IconMapPin size={16}/> #{studio.slot + 1} · {area?.name}</button>
        : <span><IconMapPin size={16}/> #{studio.slot + 1} · {area?.name}</span>}
      <ShareProject key={studio.slug} slug={studio.slug}/>
    </footer>
  </article>;
}
