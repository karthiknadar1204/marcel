import { useState } from "react";
import { IconCheck, IconChevronLeft, IconChevronRight, IconMapPin } from "@tabler/icons-react";
import { lots } from "@/lib/world/layout";
import { isPick } from "@/lib/world/directory";
import type { Studio } from "@/lib/world/types";

export function PlotPicker({
  studios,
  slot,
  select,
  original,
}: {
  studios: Studio[];
  slot: number | null;
  select: (slot: number | null) => void;
  original?: Studio;
}) {
  const [expanded, setExpanded] = useState(false);
  const [district, setDistrict] = useState(Math.floor((slot ?? 0) / lots.length));
  const claimed = new Map(
    studios
      .filter((s) => s.slug !== original?.slug && !isPick(s) && s.slug !== "private-draft")
      .map((s) => [s.slot, s]),
  );
  const full = slot !== null && claimed.has(slot);
  const address =
    slot === null
      ? "First available plot"
      : "District " + (1 + Math.floor(slot / lots.length)) + " · Plot " + ((slot % lots.length) + 1);
  return (
    <div className="mw-plots">
      <button type="button" className="mw-row" onClick={() => setExpanded(!expanded)} aria-expanded={expanded}>
        <IconMapPin />
        <span>
          {address}
          <small>{full ? "Occupied · choose another plot" : "Studio location"}</small>
        </span>
        <b>{expanded ? "Done" : "Choose plot"}</b>
      </button>
      {expanded && (
        <div className="mw-plot-map">
          <div className="mw-line">
            <button
              className="mw-icon"
              type="button"
              aria-label="Previous district"
              disabled={district === 0}
              onClick={() => setDistrict(district - 1)}
            >
              <IconChevronLeft />
            </button>
            <strong>District {district + 1}</strong>
            <button
              className="mw-icon"
              type="button"
              aria-label="Next district"
              disabled={district >= 99}
              onClick={() => setDistrict(district + 1)}
            >
              <IconChevronRight />
            </button>
          </div>
          {[-42, -21, 21, 42].map((z) => (
            <div key={z}>
              {z === 21 && <p>Fountain Square</p>}
              <div className="mw-plots-row">
                {lots
                  .filter((l) => l.z === z)
                  .sort((a, b) => a.x - b.x)
                  .map((l) => {
                    const id = district * lots.length + l.slot;
                    const occupant = claimed.get(id);
                    const label = "Plot " + (l.slot + 1);
                    return (
                      <button
                        type="button"
                        aria-label={label}
                        key={id}
                        title={occupant?.name ?? label}
                        disabled={!!occupant}
                        onClick={() => select(id)}
                        aria-pressed={slot === id}
                      >
                        {slot === id && !occupant ? <IconCheck size={16} /> : l.slot + 1}
                      </button>
                    );
                  })}
              </div>
            </div>
          ))}
          <small>Choose an open plot. Private drafts do not reserve land.</small>
          {!original && (
            <button type="button" onClick={() => select(null)}>
              Use first available plot
            </button>
          )}
        </div>
      )}
    </div>
  );
}
