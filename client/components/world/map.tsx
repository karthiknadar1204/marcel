import { StudioIcon } from "./studio-icon";
export { StudioIcon } from "./studio-icon";
import { useMemo, useState, type KeyboardEvent } from "react";
import { explore, matchProjects } from "@/lib/world/discovery";
import { IconArrowUpRight, IconBookmarkFilled, IconSearch } from "@tabler/icons-react";
import type { WorldState } from "@/hooks/use-world";
import { boatCircuit, circuit, skyCircuit, places, souvenirs } from "@/lib/world/activities";
import {
  arrival,
  distance,
  inDistrict,
  landmarks,
  lots,
  spawn,
  neighbourhoodAt,
  neighbourhoods,
  type Neighbourhood,
} from "@/lib/world/layout";
import { areaForSlot, categoryName } from "@/lib/world/weekly";
import { boardEntrance, hallEntrance } from "@/lib/world/awards";
import type { Pose, Studio } from "@/lib/world/types";
import { mapWidth, PlaceIcon, project, RegionalMap, TravelPins, type Place } from "./regional-map";
import "@/styles/world-map.css";

const destinations = [
  ...places,
  { name: "Leaderboard", ...boardEntrance },
  { name: "Hall of Fame", ...hallEntrance },
];
const portAndAirport = (
  <g>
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
        fill={l.slot < lots.length ? areaForSlot(l.slot).color : "#d88a57"}
      />
    ))}
  </g>
);

function radarSpan(pose: Pose) {
  const range = Math.max(Math.abs(pose.x), Math.abs(pose.z));
  const distanceZoom = Math.min(90, Math.max(0, range - 50) * 2);
  const motionZoom = Math.max(pose.y * 6, (Math.abs(pose.speed) - 15) * 5);
  return 96 + Math.min(194, Math.max(distanceZoom, motionZoom));
}

export function MapArt({
  w,
  full,
  overview,
  area,
  highlight,
  results,
}: {
  w: WorldState;
  full: boolean;
  overview?: boolean;
  area?: Neighbourhood;
  highlight?: string;
  results?: Studio[];
}) {
  const { pose: current, heading, race } = w.hud;
  const room = current.room && w.studios.find((s) => s.slug === current.room);
  const pose = room ? arrival(room.slot) : current;
  const studios = results ?? w.studios;
  const local = useMemo(() => inDistrict(studios, pose.district), [studios, pose.district]);
  const size = overview ? mapWidth : full ? 172 : radarSpan(pose);
  const center = area && area.id !== "creative" && !overview ? area : { x: 0, z: 0 };
  const left = (full ? center.x : pose.x) - size / 2;
  const top = (full ? center.z : pose.z) - size / 2;
  const scale = overview ? 4.4 : full ? 1 : size / 90;
  const course = race?.boat ? boatCircuit : race?.flight ? skyCircuit : circuit;
  const home = Math.hypot(pose.x, pose.z);
  const homeMarker = home > size * 0.47 ? 1 - (size * 0.31) / home : 0;
  const rotation = 180 - (heading * 180) / Math.PI;
  return (
    <svg
      className="mw-cartography"
      viewBox={[left, top, size, size].join(" ")}
      aria-label={overview ? "Regional map" : "City map"}
      role={full && !overview ? "group" : "img"}
    >
      <RegionalMap overview={!!overview} />
      {portAndAirport}
      {!overview &&
        local
          .filter(
            (s) =>
              Math.abs(lots[s.slot].x - left - size / 2) < size / 2 + 3 &&
              Math.abs(lots[s.slot].z - top - size / 2) < size / 2 + 3,
          )
          .map((s) => (
            <g
              key={s.slug}
              transform={"translate(" + lots[s.slot].x + " " + lots[s.slot].z + ")"}
              onClick={full ? () => w.openStudio(s) : undefined}
              role={full ? "button" : undefined}
              aria-label={full ? "Open " + s.name + " studio" : undefined}
              tabIndex={full ? 0 : undefined}
              onKeyDown={
                full
                  ? (e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        w.openStudio(s);
                      }
                    }
                  : undefined
              }
              className={full ? "mw-pin" : ""}
            >
              {highlight === s.slug && <circle r="6.4" stroke="#143947" strokeWidth="1.2" fill="white" />}
              <circle r="5" stroke="white" strokeWidth=".9" fill={s.color} />
              <text y="1.65" fill="white" fontSize="4.9" fontWeight="bold" textAnchor="middle">
                {s.name[0].toUpperCase()}
              </text>
            </g>
          ))}
      {!overview &&
        souvenirs.map((pt, i) =>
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
      {race && course[race.index] && (
        <circle
          cx={course[race.index].x}
          cy={course[race.index].z}
          r={4 * scale}
          fill="#00bd98"
          stroke="#fff"
          strokeWidth="1.4"
        />
      )}
      {!full && homeMarker > 0 && (
        <g
          transform={`translate(${pose.x * homeMarker} ${pose.z * homeMarker}) scale(${scale})`}
          pointerEvents="none"
        >
          <circle r="5.5" fill="#123d52" stroke="#fff" />
          <path d="M-3.6 0L0 -3.6L3.6 0H2.8V3H.7V1H-.7V3H-2.8V0Z" fill="white" />
        </g>
      )}
      {!room &&
        w.people.map((p) => (
          <circle
            key={p.id}
            cx={p.pose.x}
            cy={p.pose.z}
            r={2 * scale}
            stroke="white"
            strokeWidth={scale}
            fill="#333"
          />
        ))}
      <g transform={`translate(${pose.x} ${pose.z}) rotate(${rotation}) scale(${scale})`} pointerEvents="none">
        <path d="M0 -5L4 4L0 2L-4 4Z" strokeLinejoin="round" stroke="#fff" strokeWidth="1.4" fill="#ec4a26" />
      </g>
    </svg>
  );
}

function studioArea(studio: Studio) {
  if (studio.status === "queued" || studio.status === "past")
    return neighbourhoods.find((n) => n.id === studio.category);
  return areaForSlot(studio.slot);
}

export function Directory({ w }: { w: WorldState }) {
  const search = w.discovery;
  const [tab, setTab] = useState<string>(w.mapStart === "Projects" && search.filter === "Saved" ? "Saved" : w.mapStart);
  const [privateQuery, setPrivateQuery] = useState("");
  const browsing = tab === "Projects" || tab === "Saved";
  const query = browsing ? search.query : privateQuery;
  const setQuery = browsing ? search.setQuery : setPrivateQuery;
  const areaFilter = browsing ? search.area : "";
  const [focus, setFocus] = useState(browsing ? search.card : "");
  const travel = (p: Place) =>
    w.go({
      ...spawn,
      x: p.x,
      z: p.z,
      yaw: p.yaw ?? (p.z > 20 ? 0 : Math.PI),
      district: w.hud.pose.district,
    });
  const filter = query.toLowerCase().trim();
  const visiblePlaces = destinations.filter((p) => p.name.toLowerCase().includes(filter));
  const highlighted =
    visiblePlaces.find((p) => p.name === focus) ?? (visiblePlaces.length === 1 ? visiblePlaces[0] : null);
  const current = w.hud.pose;
  const inside = current.room && w.studios.find((studio) => studio.slug === current.room);
  const origin = inside ? arrival(inside.slot) : current;
  const list = useMemo(() => {
    if (tab === "Places") return [];
    if (tab === "Mine") {
      const matches = matchProjects(query, "");
      return [...(w.inactive ?? []), ...w.studios].filter(studio => studio.mine && matches(studio));
    }
    return explore(w.studios, query, search.filter, areaFilter, w.progress.saved);
  }, [tab, w.inactive, w.studios, query, search.filter, areaFilter, w.progress.saved]);
  const mapped = useMemo(() => tab === "Mine" ? list.filter(s => s.status !== "queued" && s.status !== "past") : list, [list, tab]);
  const activeFocus = list.find(s => s.slug === focus) ?? (filter || list.length === 1 ? list[0] : null);
  function navigate(event: KeyboardEvent) {
    if (event.altKey || event.metaKey || event.ctrlKey || event.nativeEvent.isComposing) return;
    const rows = event.currentTarget.querySelectorAll<HTMLButtonElement>(".mw-scroll .mw-row");
    if (!rows.length) return;
    const input = event.target instanceof HTMLInputElement;
    const index = Array.from(rows).findIndex(row => row === event.target);
    if (!input && index < 0) return;
    if (input && event.key === "Enter") {
      event.preventDefault();
      rows[0].click();
      return;
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const next = event.key === "ArrowDown" ? index + 1 : index < 0 ? rows.length - 1 : index - 1;
    if (next < 0) event.currentTarget.querySelector("input")?.focus();
    else rows[next % rows.length].focus();
  }
  const area =
    neighbourhoods.find((n) => n.id === areaFilter) ??
    (activeFocus ? studioArea(activeFocus) : neighbourhoodAt(origin.x, origin.z)) ??
    neighbourhoods[2];
  return (
    <div className="mw-directory">
      <div className="mw-chart">
        <MapArt w={w} full overview={tab === "Places"} area={area}
          highlight={activeFocus?.slug} results={mapped} />
        {tab === "Places" ? (
          <>
            <TravelPins travel={travel} focus={highlighted?.name ?? ""} />
            {highlighted && (
              <i
                className="mw-spot"
                aria-hidden="true"
                style={{ left: project(highlighted.x), top: project(highlighted.z) }}
              />
            )}
            <div className="mw-compass" aria-hidden="true">
              N
              <svg viewBox="0 0 20 24">
                <path d="M10 0L19 23L10 18L1 23Z" fill="#17394b" />
                <path d="M10 0L19 23L10 18Z" fill="white" />
              </svg>
            </div>
            <div className="mw-scale" aria-hidden="true">
              200 m
            </div>
          </>
        ) : (
          <button className="mw-area-travel" onClick={() => travel(area)} disabled={w.failed}>
            {area.name} <IconArrowUpRight size={14} />
          </button>
        )}
      </div>
      <div className="mw-results" onKeyDown={navigate}>
        <label className="mw-search">
          <IconSearch size={18} />
          <input
            aria-label="Search the map"
            type="search"
            placeholder={tab === "Places" ? "Search places" : "Project, maker, tag or #plot"}
            value={query}
            onChange={(e) => { setFocus(""); setQuery(e.target.value); }}
          />
        </label>
        <div className="mw-tabs">
          {["Projects", "Places", "Saved", "Mine"].map((label) => (
            <button
              key={label}
              aria-pressed={tab === label}
              onClick={() => {
                setTab(label);
                if (label === "Saved") search.setFilter("Saved");
                if (label === "Projects" && search.filter === "Saved") search.setFilter("All");
                setPrivateQuery("");
                setFocus("");
              }}
            >
              {label}
            </button>
          ))}
        </div>
        {browsing && (
          <select
            className="mw-filter"
            aria-label="Filter by neighbourhood"
            value={areaFilter}
            onChange={(e) => {
              search.setArea(e.target.value);
              setFocus("");
            }}
          >
            <option value="">All neighbourhoods</option>
            {neighbourhoods.map((n) => (
              <option key={n.id} value={n.id}>
                {n.name} · {categoryName(n.id)}
              </option>
            ))}
          </select>
        )}
        {browsing && (
          <div className="mw-map-card-link">
            <button className="mw-discovery-link" onClick={() => { search.setCard(""); w.setPanel("discover"); }}>
              Browse project cards <IconArrowUpRight size={16}/>
            </button>
            {search.filter !== "All" && search.filter !== "Saved" ?
              <button aria-label={"Clear filter " + search.filter} onClick={() => search.setFilter("All")}>
                {search.filter} ×
              </button>
              : <small>{list.length} {list.length === 1 ? "studio" : "studios"}</small>}
          </div>
        )}
        <div className="mw-scroll" key={tab + areaFilter + query}>
          {tab === "Places"
            ? visiblePlaces.map((p) => (
                <button
                  className="mw-row"
                  key={p.name}
                  aria-label={p.name}
                  onPointerEnter={() => setFocus(p.name)}
                  onPointerLeave={() => setFocus("")}
                  onFocus={() => setFocus(p.name)}
                  onBlur={() => setFocus("")}
                  onClick={() => travel(p)}
                >
                  <PlaceIcon name={p.name} />
                  <span>{p.name}</span>
                  <span className="mw-distance">{Math.round(distance(origin, p))} m</span>
                  <IconArrowUpRight />
                </button>
              ))
            : list.map((s) => (
                <button
                  className="mw-row"
                  key={s.slug}
                  data-highlighted={activeFocus?.slug === s.slug}
                  onClick={() => w.openStudio(s)}
                  onPointerEnter={() => setFocus(s.slug)}
                  onFocus={() => setFocus(s.slug)}
                >
                  <StudioIcon studio={s} />
                  <span>
                    {s.name}
                    <small>
                      {s.status === "queued"
                        ? "Queued · #" + s.queuePosition
                        : s.status === "past"
                          ? "Past studio · Resubmit"
                          : `#${s.slot + 1} · ${areaForSlot(s.slot)?.name} · ${s.guide?.maker || categoryName(s.category)}`}
                    </small>
                  </span>
                  {w.progress.saved.includes(s.slug) ? <IconBookmarkFilled /> : <IconArrowUpRight />}
                </button>
              ))}
          {tab === "Places" && !visiblePlaces.length && <p>No places found.</p>}
          {!list.length && tab !== "Places" && (
            <p>
              {browsing && (query || areaFilter || (search.filter !== "All" && search.filter !== "Saved"))
                ? <>No matching studios. <button className="mw-discovery-link" onClick={() => {
                    search.reset();
                    setTab("Projects");
                  }}>Reset filters</button></>
                : tab === "Saved"
                ? "Save a project to find it here."
                : tab === "Mine" && !query
                  ? "Add a project to open your first studio."
                  : "No projects found."}
            </p>
          )}
        </div>
        <div className="mw-nav-week">
          <button className="mw-secondary" onClick={() => w.setPanel("leaderboard")}>
            Leaderboard
          </button>
          <button className="mw-secondary" onClick={() => w.setPanel("hall")}>
            Hall of Fame
          </button>
        </div>
      </div>
    </div>
  );
}
