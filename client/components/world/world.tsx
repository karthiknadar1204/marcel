import "@/styles/world-hud.css";
import { nearAward } from "@/lib/world/awards";
import { Upvote } from "./competition";
import { useEffect, useRef, useState } from "react";
import {
  IconArrowUpRight,
  IconArrowRight,
  IconCar,
  IconCheck,
  IconChevronRight,
  IconDeviceGamepad2,
  IconDots,
  IconMap,
  IconMenu2,
  IconMessageCircle,
  IconPlus,
  IconSearch,
  IconStarFilled,
  IconTrophy,
  IconUser,
  IconX,
} from "@tabler/icons-react";
import Link from "next/link";
import { useWorld, type WorldState } from "@/hooks/use-world";
import { boatCircuit, circuit, skyCircuit, displayTime, locationName, souvenirs } from "@/lib/world/activities";
import { nearSlot } from "@/lib/world/engine";
import { isPick, isPreview, record, updateStudio } from "@/lib/world/directory";
import { areaForSlot } from "@/lib/world/weekly";
import { landmarkAt, lots } from "@/lib/world/layout";
import { defaultFurniture, onDisplay } from "@/lib/world/interior/furniture";
import { SaveProject } from "./studio";
import { Furnish } from "./furnish";
import type { Studio, World } from "@/lib/world/types";
import { boardingPoint, isAircraft } from "@/lib/world/geography";
import { board, Touch, useShortcuts, rides, exits, ride as switchRide, interact } from "./controls";
import { MapArt, StudioIcon } from "./map";
import { CameraControls } from "./camera-controls";
import { StreetLabels } from "./street-labels";
import { Panels } from "./panels";

function Decorator({ w, studio }: { w: WorldState; studio: Studio }) {
  const runtime = w.runtime();
  useEffect(() => {
    runtime?.decorate(true);
    return () => runtime?.decorate(false);
  }, [runtime]);
  return (
    <Furnish
      studio={studio}
      owner={w.me?.id ?? w.visitor}
      game={runtime}
      initial={studio.furniture ?? defaultFurniture}
      close={w.close}
      onPreview={(items) => runtime?.layout(items)}
      onSave={async (items) => {
        if (isPreview(studio)) {
          w.patch({ draft: { ...studio, furniture: items } });
        } else {
          await updateStudio("/" + studio.slug, "PATCH", { furniture: items });
          await w.refresh();
        }
        w.close();
        w.toast("Layout saved");
      }}
    />
  );
}

function Proximity({ w }: { w: WorldState }) {
  const { pose } = w.hud;
  const slot = pose.mode === "walk" ? nearSlot(pose) : undefined;
  const studio = pose.room
    ? w.studios.find((s) => s.slug === pose.room)
    : slot === undefined
      ? null
      : w.studios.find((s) => s.slot === slot + pose.district * lots.length);
  const [introHidden, hideIntro] = useState("");
  const [dismissed, setDismissed] = useState("");
  const seen = useRef("");
  useEffect(() => {
    if (!studio) {
      seen.current = "";
      return;
    }
    if (studio.slug === seen.current) return;
    seen.current = studio.slug;
    void record(studio, w.visitor, "visit").catch(() => {});
  }, [studio, w.visitor]);
  if (w.panel || pose.mode !== "walk") return null;
  if (pose.room && studio) {
    const studios = w.studios.filter((s) => !isPreview(s));
    const next = studios[(studios.indexOf(studio) + 1) % studios.length];
    return (
      <>
      {introHidden !== studio.slug && !w.notice && (
        <aside className="mw-glass mw-studio-intro">
          <header>
            <b>{studio.guide?.maker ? "By " + studio.guide.maker : studio.name}</b>
            <button aria-label="Hide welcome card" onClick={() => hideIntro(studio.slug)}><IconX size={16}/></button>
          </header>
          <p>{studio.guide?.update || studio.description || new URL(studio.url).hostname}</p>
          <button className="mw-discovery-link" onClick={() => w.openStudio(studio)}>
            {studio.furniture?.some(onDisplay) ? "View exhibits" : "Project details"}
            <IconChevronRight size={15}/>
          </button>
        </aside>
      )}
      <section className="mw-near mw-glass mw-indoor">
        <button className="mw-row" onClick={() => w.openStudio(studio)}>
          <StudioIcon studio={studio} />
          <span>
            {studio.name}
            <small>
              {isPreview(studio)
                ? "Private preview"
                : isPick(studio)
                  ? new URL(studio.url).hostname
                  : `${studio.visits} ${studio.visits === 1 ? "visitor" : "visitors"} · ${studio.clicks} ${studio.clicks === 1 ? "click" : "clicks"}`}
            </small>
          </span>
          <IconChevronRight />
        </button>
        <Upvote w={w} studio={studio} compact />
        {!isPreview(studio) && <SaveProject w={w} studio={studio} />}
        <a
          className="mw-primary"
          aria-label="Visit site"
          href={studio.url}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => void record(studio, w.visitor, "click").catch(() => {})}
        >
          <span>Visit site</span>
          <IconArrowUpRight size={16} />
        </a>
        {next && next !== studio && (
          <button
            className="mw-secondary mw-next"
            aria-label="Next project"
            title={"Next project · " + next.name}
            onClick={() => w.enter(next)}
          >
            <span>Next</span>
            <IconArrowRight size={16} />
          </button>
        )}
        {studio.mine && (
          <button className="mw-secondary" onClick={() => w.setPanel("furnish")}>
            Decorate
          </button>
        )}
        <button className="mw-secondary" aria-label="Leave studio" onClick={() => w.visit(studio)}>
          Leave
        </button>
      </section>
      </>
    );
  }
  const site = pose.mode === "walk" ? boardingPoint(pose) : undefined;
  const car = w.hud.nearbyCar && (
    <button className="mw-icon" onClick={() => interact(w)} title="Take car (E)" aria-label="Take car">
      <IconCar />
    </button>
  );
  const placeAward = pose.mode === "walk" ? nearAward(pose) : null;
  if (placeAward)
    return (
      <section className="mw-near mw-glass">
        <button className="mw-row" onClick={() => w.setPanel(placeAward === "hall" ? "hall" : "leaderboard")}>
          <IconTrophy />
          <span>
            {placeAward === "hall" ? "Hall of Fame" : "Weekly leaderboard"}
            <small>{placeAward === "hall" ? "See previous winners" : "Discover the top projects"}</small>
          </span>
          {!car && <kbd>E</kbd>}
          <IconChevronRight />
        </button>
        {car}
      </section>
    );
  if (car && !site && (slot === undefined || studio?.slug === dismissed))
    return (
      <section className="mw-near mw-glass">
        <button className="mw-row" aria-label="Take car" onClick={() => interact(w)}>
          <IconCar />
          <span>
            {w.hud.nearbyCar}
            <small>Take car</small>
          </span>
          <kbd>E</kbd>
          <IconChevronRight />
        </button>
      </section>
    );
  if (!studio && slot !== undefined && pose.mode === "walk")
    return (
      <section className="mw-near mw-glass">
        <button className="mw-row" onClick={() => w.designAt(slot + pose.district * lots.length)}>
          <IconPlus />
          <span>
            {areaForSlot(slot)?.name}
            <small>Add a project · Automatic placement</small>
          </span>
          {!car && <kbd>E</kbd>}
          <IconChevronRight />
        </button>
        {car}
      </section>
    );
  if (studio && studio.slug !== dismissed)
    return (
      <section className="mw-near mw-glass">
        <button className="mw-row" onClick={() => w.openStudio(studio)}>
          <StudioIcon studio={studio} />
          <span>
            {studio.name}
            <small>{isPreview(studio) ? "Private preview" : studio.description || new URL(studio.url).hostname}</small>
          </span>
          <IconChevronRight />
        </button>
        {car}
        {(!isPreview(studio) || !studio.hosted) && (
          <button className="mw-primary" aria-label="Enter studio" onClick={() => w.enter(studio)}>
            Enter {!w.hud.nearbyCar && <kbd>E</kbd>}
          </button>
        )}
        <button className="mw-icon" onClick={() => setDismissed(studio.slug)} aria-label="Dismiss studio">
          <IconX />
        </button>
      </section>
    );
  const place = landmarkAt(pose);
  if (place) {
    const { label, panel } = place;
    return (
      <section className="mw-near mw-glass">
        <button className="mw-row" onClick={() => w.setPanel(panel)}>
          <span>
            {place.name}
            <small>{label}</small>
          </span>
          <IconChevronRight />
        </button>
      </section>
    );
  }
  if (site === "airport") {
    return (
      <section className="mw-near mw-glass mw-airport">
        <button className="mw-row" onClick={() => board(w, site)}>
          <span>
            Marcel Airport<small>Choose a ride</small>
          </span>
        </button>
        <button className="mw-primary" onClick={() => switchRide(w, "plane")}>
          Fly plane
        </button>
        <button className="mw-secondary" onClick={() => switchRide(w, "helicopter")}>
          Helicopter
        </button>
        {car}
      </section>
    );
  }
  if (site) {
    const [name, action] = {
      plane: ["Runway", "Fly plane"],
      helicopter: ["Helipad", "Fly helicopter"],
      stunts: ["Stunt park", "Skate ramps"],
      surf: ["Surf beach", "Go surfing"],
    }[site];
    return (
      <section className="mw-near mw-glass">
        <button className="mw-row" onClick={() => board(w, site)}>
          <span>
            {name}
            <small>{action}</small>
          </span>
          {!car && <kbd>E</kbd>}
          <IconChevronRight />
        </button>
        {car}
      </section>
    );
  }
  if (!w.progress.tutorial || pose.mode !== "walk" || w.failed) return null;
  return (
    <div className="mw-tutorial mw-glass">
      <span className="mw-desktop">
        <kbd>WASD</kbd> Walk <span>Drag to look around</span> <span>Click to walk or explore a studio</span>
      </span>
      <span className="mw-mobile">Tap to walk or explore a studio</span>
      <button className="mw-icon" aria-label="Dismiss controls" onClick={() => w.patch({ tutorial: false })}>
        <IconX />
      </button>
    </div>
  );
}

function Activity({ w }: { w: WorldState }) {
  const { pose, race, heading } = w.hud;
  if (!race) return null;
  const gates = race.boat ? boatCircuit : race.flight ? skyCircuit : circuit;
  const next = gates[race.index];
  const direction = heading - Math.atan2(next.x - pose.x, next.z - pose.z);
  return (
    <div className="mw-race mw-glass">
      <span style={{ transform: "rotate(" + direction + "rad)" }}>↑</span>
      <strong>{displayTime(race.elapsed)}</strong> Gate {race.index + 1} / {gates.length}
      <button className="mw-icon" aria-label="End race" onClick={() => w.runtime()?.stopRace()}>
        <IconX />
      </button>
    </div>
  );
}

export default function Experience({
  world,
  target,
  origin,
}: {
  world: World | null;
  target: string;
  origin: string;
}) {
  const w = useWorld(world, target, origin);
  useShortcuts(w);
  const { canvas, hoverLabel } = w;
  const { pose } = w.hud;
  const inside = w.studios.find((s) => s.slug === pose.room);
  const ride = rides.find((r) => r.mode === pose.mode);
  const Vehicle = pose.mode === "walk" ? IconCar : (ride?.icon ?? IconCar);
  const chat = w.messages.at(-1);
  return (
    <main className="mw" data-riding={pose.mode !== "walk"} data-racing={!!w.hud.race} aria-label="Marcel World">
      <canvas
        className="mw-scene"
        ref={canvas}
        tabIndex={0}
        aria-label="Port Marcel. Move with WASD or arrows, drag to look around. M opens map, Escape opens menu."
      />
      <StreetLabels layer={w.street} studios={w.studios} district={pose.district} open={w.openStudio}
        hidden={!!w.panel || w.failed || !!pose.room || !!w.hud.race || pose.mode !== "walk"} />
      <span ref={hoverLabel} className="mw-hover" hidden aria-hidden="true" />
      {w.panel === "furnish" && inside?.mine ? (
        <Decorator key={inside.slug} w={w} studio={inside} />
      ) : (
        <>
          {w.failed && (
            <div className="mw-unavailable">
              <p>3D view unavailable. You can still browse projects on the map.</p>
              <button className="mw-primary" onClick={() => w.openMap("Projects")}>
                Browse projects
              </button>
            </div>
          )}
          <header className="mw-header">
            <div className="mw-cluster">
              <div className="mw-brand mw-glass">
                <Link href={w.me ? "/" + w.me.workspaceSlug : "/"} aria-label="Back to Marcel">
                  <span className="marcel-mark" />
                </Link>
                <strong>Marcel World</strong>
                <button
                  onClick={() => w.setPanel("people")}
                  aria-label="Online players"
                  title={inside ? "Players in this studio" : "Players in this district"}
                >
                  <i className={w.online ? "is-online" : ""} />
                  {w.online ? (
                    <>
                      {w.people.length + 1}
                      <span> online</span>
                    </>
                  ) : (
                    "Solo"
                  )}
                </button>
              </div>
              <button className="mw-count mw-glass" onClick={() => w.setPanel("collection")} title="City stars">
                <IconStarFilled size={16} />
                {w.progress.collected.length} / {souvenirs.length}
              </button>
            </div>
            <nav className="mw-cluster" aria-label="World navigation">
              <button
                className="mw-board-link mw-glass"
                aria-label="Weekly leaderboard"
                title="Weekly leaderboard (L)"
                onClick={() => w.setPanel("leaderboard")}
              >
                <IconTrophy size={19} />
              </button>
              <button
                className="mw-explore mw-glass"
                title="Explore projects (M)"
                aria-label="Explore projects"
                onClick={() => w.openMap("Projects")}
              >
                <IconSearch size={17} />
                <span>Explore<span> projects</span></span>
              </button>
              <button className="mw-primary" aria-label="Add project" onClick={() => w.designAt(null)}>
                <IconPlus size={18} />
                <span>Add project</span>
              </button>
              <button
                className="mw-icon mw-glass"
                aria-label="Menu"
                title="Menu (Esc)"
                onClick={() => w.setPanel("menu")}
              >
                <IconMenu2 />
              </button>
            </nav>
          </header>
          <Activity w={w} />
          {!inside && (
            <div className="mw-location">
              <button
                className="mw-radar"
                onClick={() =>
                  w.openMap(Math.max(Math.abs(pose.x), Math.abs(pose.z)) > 70 ? "Places" : "Projects")
                }
                aria-label="World map"
                title="World map (M)"
              >
                <MapArt w={w} full={false} />
                <span>N</span>
              </button>
              <button className="mw-place mw-glass" onClick={() => w.openMap("Places")}>
                <IconMap size={15} />
                {locationName(pose)}
              </button>
            </div>
          )}
          <Touch w={w} />
          {!w.hud.race && <Proximity w={w} />}
          <div className="mw-dock mw-glass">
            <button aria-label="Avatar" onClick={() => w.setPanel("avatar")} title="Your avatar (V)">
              <IconUser />
              <span>Avatar</span>
            </button>
            <button aria-label="Rides" onClick={() => w.setPanel("rides")} title="Switch ride (R)">
              <Vehicle />
              <span>{pose.mode === "walk" ? "Rides" : ride?.label}</span>
            </button>
            <button aria-label="Play" onClick={() => w.setPanel("games")} title="Activities (G)">
              <IconDeviceGamepad2 />
              <span>Play</span>
            </button>
            <button aria-label="Chat" onClick={() => w.setPanel("chat")} title="Chat (Enter)">
              <IconMessageCircle />
              <span>Chat</span>
            </button>
            <button onClick={() => w.setPanel("gestures")} aria-label="Emotes" title="Emotes (T)">
              <IconDots />
            </button>
          </div>
          <div className="mw-side">
            {pose.mode !== "walk" && (
              <div className="mw-vehicle mw-glass">
                <span className="mw-speed">
                  {Math.round(Math.abs(pose.speed) * 3.6)} km/h{" "}
                  {isAircraft(pose.mode) && " · " + Math.round(pose.y) + " m"}
                </span>
                <button className="mw-exit" aria-label={exits[pose.mode]} onClick={() => switchRide(w, "walk")}>
                  {exits[pose.mode]} <kbd>E</kbd>
                </button>
              </div>
            )}
            {!inside && <CameraControls w={w} />}
          </div>
          {chat && chat.id !== "self" && !w.panel && (
            <button className="mw-bubble mw-glass" key={w.messages.length} onClick={() => w.setPanel("chat")}>
              <b>{chat.name}</b> {chat.text}
            </button>
          )}
          {w.notice && !w.hud.race && (
            <div role="status" className="mw-toast">
              <IconCheck size={16} />
              {w.notice}
            </div>
          )}
          <Panels w={w} />
        </>
      )}
    </main>
  );
}
