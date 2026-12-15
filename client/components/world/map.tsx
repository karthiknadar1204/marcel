import { useState } from "react";
import { IconArrowUpRight, IconBookmarkFilled, IconMapPin, IconSearch } from "@tabler/icons-react";
import type { WorldState } from "@/hooks/use-world";
import { airport } from "@/lib/world/geography";
import { circuit, skyCircuit, places, souvenirs } from "@/lib/world/activities";
import { arrival, inDistrict, landmarks, lots, spawn } from "@/lib/world/layout";
import type { Studio } from "@/lib/world/types";

export function MapArt({ w, full, overview }: { w: WorldState; full: boolean; overview?: boolean }) {
  const { pose: current, heading, race } = w.hud;
  const room = current.room && w.studios.find((s) => s.slug === current.room);
  const pose = room ? arrival(room.slot) : current;
  const local = inDistrict(w.studios, pose.district);
  const size = overview ? 364 : full ? 172 : race?.flight || current.y > 12 ? 178 : 96;
  const left = overview ? -108 : full ? -86 : pose.x - size / 2;
  const top = overview ? -182 : full ? -86 : pose.z - size / 2;
  const course = race?.flight ? skyCircuit : circuit;
  return (
    <svg className="mw-cartography" viewBox={[left, top, size, size].join(" ")} aria-label="City map" role="img">
      <rect x="-300" y="-250" width="700" height="500" fill="#73c3d8" />
      <rect x="114" y="-91" width="108" height="182" rx="4" fill="#b5ce9f" stroke="#ffe6af" strokeWidth="3" />
      <path d="M69 31H193M165 64V-49H147M164 64H193" stroke="#fffbf4" strokeWidth="7" fill="none" />
      <rect x="181" y="-84" width="24" height="168" rx="3" fill="#657481" />
      <path d="M193 -81V81" stroke="#fff" strokeWidth="1.7" strokeDasharray="6 5" />
      <rect x="121" y="-1" width="30" height="16" fill="#718c9c" />
      <rect x="117" y="40" width="42" height="46" fill="#818a95" />
      {[125, 138, 151].map((x) => (
        <rect key={x} x={x - 4} y="55" width="8" height="14" fill="#ffb466" />
      ))}
      <circle cx="148" cy="-49" r="9" fill="#2e8099" stroke="#fff" />
      <text x="148" y="-46" fill="#fff" fontSize="8" textAnchor="middle">
        H
      </text>
      {overview && (
        <g onClick={() => w.go({ ...spawn, ...airport, district: current.district })} className="mw-pin">
          <rect x="116" y="-27" width="66" height="19" fill="#18252d" rx="8" />
          <text x="149" y="-14" fontSize="11" fontWeight="bold" fill="white" textAnchor="middle">
            Airport
          </text>
        </g>
      )}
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
          cx={course[race.index].x}
          cy={course[race.index].z}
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
        <MapArt w={w} full overview={tab === "Places"} />
        <span>{tab === "Places" ? "Port Marcel" : "Project district " + (w.hud.pose.district + 1)}</span>
      </div>
      <div className="mw-results">
        <label className="mw-search">
          <IconSearch size={18} />
          <input
            aria-label="Search the map"
            placeholder={tab === "Places" ? "Search places" : "Search projects"}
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
