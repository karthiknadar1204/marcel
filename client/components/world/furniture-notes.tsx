import { IconArrowUpRight } from "@tabler/icons-react";
import type { Studio } from "@/lib/world/types";
import { labels, PlanIcon } from "./furniture-plan";
import "@/styles/world-furnish-notes.css";

export function FurnitureNotes({ studio }: { studio: Studio }) {
  const exhibits = studio.furniture?.filter((item) => item.url || item.note);
  if (!exhibits?.length) return null;
  return (
    <section className="mw-exhibits" aria-label="On display">
      <h3>On display</h3>
      {exhibits.map((item, index) => (
        <div key={index} className="mw-exhibit">
          {item.image ? (
            <i style={{ backgroundImage: 'url("' + item.image + '")' }} />
          ) : (
            <PlanIcon {...item} />
          )}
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
          </div>
        </div>
      ))}
    </section>
  );
}
