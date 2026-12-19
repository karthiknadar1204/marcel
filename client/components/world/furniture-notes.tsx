import { IconArrowUpRight, IconPhoto } from "@tabler/icons-react";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { onDisplay } from "@/lib/world/interior/furniture";
import type { Studio } from "@/lib/world/types";
import { labels, PlanIcon } from "./furniture-plan";
import "@/styles/world-furnish-notes.css";

export function FurnitureNotes({ studio, focus }: { studio: Studio; focus?: number }) {
  const exhibits = studio.furniture?.filter(onDisplay);
  const selected = useRef<HTMLElement>(null);
  const [expanded, setExpanded] = useState(focus);
  useEffect(() => {
    if (focus === undefined) return;
    const frame = requestAnimationFrame(() => {
      selected.current?.focus({ preventScroll: true });
      selected.current?.scrollIntoView({ block: "center" });
    });
    return () => cancelAnimationFrame(frame);
  }, [focus]);
  if (!exhibits?.length) return null;
  return (
    <section className="mw-exhibits" aria-label="On display">
      <h3>On display</h3>
      {exhibits.map((item, index) => (
        <article key={index} className="mw-exhibit" ref={focus === index ? selected : null}
          aria-label={"Exhibit " + (index + 1)} tabIndex={-1}>
          <PlanIcon kind={item.kind} color={item.color ?? studio.color} />
          <div>
            <small>
              <b>{index + 1}</b> {labels[item.kind]}
            </small>
            {item.note && <p>{item.note}</p>}
            {item.url && (
              <a href={item.url} target="_blank" rel="noopener noreferrer ugc" title={item.url}>
                {new URL(item.url).hostname} <IconArrowUpRight size={15} />
              </a>
            )}
            {item.image && (
              <button type="button" aria-expanded={expanded === index}
                onClick={() => setExpanded(expanded === index ? undefined : index)}>
                <IconPhoto size={15} /> {expanded === index ? "Hide artwork" : "View artwork"}
              </button>
            )}
          </div>
          {item.image && expanded === index && (
            <Image src={item.image} alt={item.note || studio.name + " · " + labels[item.kind]}
              width={512} height={320} unoptimized />
          )}
        </article>
      ))}
    </section>
  );
}
