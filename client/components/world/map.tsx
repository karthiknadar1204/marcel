import { useState } from "react";
import { IconArrowUpRight, IconBookmarkFilled, IconMapPin, IconSearch } from "@tabler/icons-react";
import type { WorldState } from "@/hooks/use-world";
import { circuit, places, souvenirs } from "@/lib/world/activities";
import { arrival, inDistrict, landmarks, lots, spawn } from "@/lib/world/layout";
import type { Studio } from "@/lib/world/types";

export function MapArt({ w, full }: { w: WorldState; full: boolean }) {
  const { pose: current, heading, race } = w.hud;
  const room = current.room && w.studios.find((s) => s.slug === current.room);
  const pose = room ? arrival(room.slot) : current;
  const local = inDistrict(w.studios, pose.district);
  const size = full ? 172 : 96;
  const left = full ? -86 : pose.x - size / 2;
  const top = full ? -86 : pose.z - size / 2;
  return (
    <svg className="mw-cartography" viewBox={[left, top, size, size].join(" ")} aria-label="City map" role="img">
      <rect x="-200" y="-200" width="400" height="400" fill="#73c3d8" />
      <rect x="-71" y="-71" width="142" height="142" fill="#ffe0a9" stroke="#a7dde2" strokeWidth="3" rx="4" />
      <rect x="-69" y="-69" width="138" height="138" rx="3" fill="#a8ca93" />
      <path d="M-53 -53H53V53H-53Z" fill="#e7dcc9" />
      <path d="M-55 -70V70M55 -70V70M0 -70V-12M0 70V12M-70 -31H70M-70 31H70" stroke="#fffefa" strokeWidth="6" />
      <path d="M-50 -13H50V13H-50Z" fill="#fff1d8" />
      <circle r="11" fill="#ecd5b2" stroke="#fff" strokeWidth="1.5" />
      <circle r="4" fill="#6dbae3" />
      {[...lots, ...landmarks].map((l) => (
        <rect
          key={l.slot}
          x={l.x - 4.7}
          y={l.z - 4.5}
          width="9.4"
          height="9"
          rx="1.3"
          fill={l.slot < 32 ? "#bcada3" : "#d88a57"}
        />
      ))}
      {local.map((s) => (
        <g
          key={s.slug}
          transform={"translate(" + lots[s.slot].x + " " + lots[s.slot].z + ")"}
          onClick={full ? () => w.openStudio(s) : undefined}
          className={full ? "mw-pin" : ""}
        >
          <circle r="5" stroke="white" strokeWidth=".9" fill={s.color} />
          <text y="1.65" fill="white" fontSize="4.9" fontWeight="bold" textAnchor="middle">
            {s.name[0].toUpperCase()}
          </text>
        </g>
      ))}
      {souvenirs.map((pt, i) =>
        w.progress.collected.includes(i) ? null : (
          <path
            key={i}
            transform={"translate(" + pt.x + " " + pt.z + ")"}
            d="M0 -3L1 -1L3 0L1 1L0 3L-1 1L-3 0L-1 -1Z"
            stroke="white"
            strokeWidth=".65"
            fill="#eb9825"
          />
        ),
      )}
      {race && (
        <circle
          cx={circuit[race.index].x}
          cy={circuit[race.index].z}
          r="4"
          fill="#00bd98"
          stroke="#fff"
          strokeWidth="1.4"
        />
      )}
      {!room &&
        w.people.map((p) => <circle key={p.id} cx={p.pose.x} cy={p.pose.z} r="2" stroke="white" fill="#333" />)}
      <g transform={"translate(" + pose.x + " " + pose.z + ") rotate(" + (180 - (heading * 180) / Math.PI) + ")"}>
        <path d="M0 -5L4 4L0 2L-4 4Z" strokeLinejoin="round" stroke="#fff" strokeWidth="1.4" fill="#172438" />
      </g>
    </svg>
  );
}

export function StudioIcon({ studio }: { studio: Studio }) {
  return (
    <span className="mw-tile" style={{ backgroundColor: studio.color }}>
      {studio.name[0].toUpperCase()}
    </span>
  );
}

export function Directory({ w }: { w: WorldState }) {
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState("Projects");
  const filter = query.toLowerCase().trim();
  const list = w.studios.filter(
    (s) =>
      (tab === "Saved" ? w.progress.saved.includes(s.slug) : tab === "Mine" ? s.mine : true) &&
      [s.name, s.url, s.category, s.description].some((x) => x.toLowerCase().includes(filter)),
  );
  return (
    <div className="mw-directory">
      <div className="mw-chart">
        <MapArt w={w} full />
        <span>District {w.hud.pose.district + 1}</span>
      </div>
      <div className="mw-results">
        <label className="mw-search">
          <IconSearch size={18} />
          <input
            aria-label="Search the map"
            placeholder="Search the map"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <div className="mw-tabs">
          {["Projects", "Places", "Saved", "Mine"].map((label) => (
            <button
              key={label}
              aria-pressed={tab === label}
              onClick={() => {
                setTab(label);
                setQuery("");
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="mw-scroll">
          {tab === "Places"
            ? places
                .filter((p) => p.name.toLowerCase().includes(filter))
                .map((p, i) => (
                  <button
                    className="mw-row"
                    key={p.name}
                    onClick={() =>
                      w.go({
                        ...spawn,
                        x: p.x,
                        z: p.z,
                        yaw: p.yaw ?? (p.z > 20 ? 0 : Math.PI),
                        district: w.hud.pose.district,
                      })
                    }
                  >
                    <span className="mw-tile" style={{ backgroundColor: i % 2 ? "#2e8791" : "#4371bb" }}>
                      <IconMapPin />
                    </span>
                    <span>{p.name}</span>
                    <IconArrowUpRight />
                  </button>
                ))
            : list.map((s) => (
                <button className="mw-row" key={s.slug} onClick={() => w.openStudio(s)}>
                  <StudioIcon studio={s} />
                  <span>
                    {s.name}
                    <small>
                      {s.category} · District {1 + Math.floor(s.slot / lots.length)}
                    </small>
                  </span>
                  {w.progress.saved.includes(s.slug) ? <IconBookmarkFilled /> : <IconArrowUpRight />}
                </button>
              ))}
          {tab === "Places" && !places.some((p) => p.name.toLowerCase().includes(filter)) && (
            <p>No places found.</p>
          )}
          {!list.length && tab !== "Places" && (
            <p>
              {tab === "Saved"
                ? "Save a project to find it here."
                : tab === "Mine"
                  ? "Add a project to open your first studio."
                  : "No projects found."}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
