import { useEffect, useRef, useState } from "react";
import {
  IconCamera,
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
  IconUser,
  IconUsers,
  IconX,
} from "@tabler/icons-react";
import Link from "next/link";
import { useWorld, type WorldState } from "@/hooks/use-world";
import { circuit, displayTime, locationName, souvenirs } from "@/lib/world/activities";
import { nearSlot } from "@/lib/world/engine";
import { isPick, record, updateStudio } from "@/lib/world/directory";
import { landmarks, lots } from "@/lib/world/layout";
import { defaultFurniture } from "@/lib/world/interior/furniture";
import { Furnish } from "./furnish";
import type { Studio, World } from "@/lib/world/types";
import { Touch, useShortcuts, rides } from "./controls";
import { MapArt, StudioIcon } from "./map";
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
      initial={studio.furniture ?? defaultFurniture}
      close={w.close}
      onPreview={(items) => runtime?.layout(items)}
      onSave={async (items) => {
        await updateStudio("/" + studio.slug, "PATCH", { furniture: items });
        await w.refresh();
        w.close();
        w.toast("Layout saved");
      }}
    />
  );
}

function Proximity({ w }: { w: WorldState }) {
  const { pose } = w.hud;
  const slot = pose.mode === "glide" ? undefined : nearSlot(pose);
  const studio = pose.room
    ? w.studios.find((s) => s.slug === pose.room)
    : slot === undefined
      ? null
      : w.studios.find((s) => s.slot === slot + pose.district * lots.length);
  const [dismissed, setDismissed] = useState("");
  const seen = useRef("");
  useEffect(() => {
    if (!studio) {
      seen.current = "";
      return;
    }
    if (studio.slug === seen.current) return;
    seen.current = studio.slug;
    if (!isPick(studio)) void record(studio, w.visitor, "visit").catch(() => {});
  }, [studio, w.visitor]);
  if (w.panel || pose.mode === "glide") return null;
  if (pose.room && studio)
    return (
      <section className="mw-near mw-glass mw-indoor">
        <button className="mw-row" onClick={() => w.openStudio(studio)}>
          <StudioIcon studio={studio} />
          <span>
            {studio.name}
            <small>View project</small>
          </span>
          <IconChevronRight />
        </button>
        {studio.mine && (
          <button className="mw-primary" onClick={() => w.setPanel("furnish")}>
            Decorate
          </button>
        )}
        <button className="mw-secondary" aria-label="Leave studio" onClick={() => w.visit(studio)}>
          Leave
        </button>
      </section>
    );
  if (studio && studio.slug !== dismissed)
    return (
      <section className="mw-near mw-glass">
        <button className="mw-row" onClick={() => w.openStudio(studio)}>
          <StudioIcon studio={studio} />
          <span>
            {studio.name}
            <small>{studio.slug === "private-draft" ? "Private preview" : new URL(studio.url).hostname}</small>
          </span>
          <IconChevronRight />
        </button>
        {studio.slug !== "private-draft" && (
          <button className="mw-primary" aria-label="Enter studio" onClick={() => w.enter(studio)}>
            Enter
          </button>
        )}
        <button className="mw-icon" onClick={() => setDismissed(studio.slug)} aria-label="Dismiss studio">
          <IconX />
        </button>
      </section>
    );
  const place = landmarks.find((l) => Math.abs(pose.x - l.x) < 5 && Math.abs(pose.z - l.z - l.dir * 6.6) < 3.3);
  if (place) {
    const [label, panel] = (
      [
        ["Play a game", "games"],
        ["Open chat", "chat"],
        ["City radio", "menu"],
        ["Style your avatar", "avatar"],
      ] as const
    )[place.slot - 32];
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
  if (!w.progress.tutorial || pose.mode !== "walk") return null;
  return (
    <div className="mw-tutorial mw-glass">
      <span className="mw-desktop">
        <kbd>W A S D</kbd> Move · Drag to look · Scroll to zoom
      </span>
      <span className="mw-mobile">Move with the stick · Drag to look</span>
      <button className="mw-icon" aria-label="Dismiss controls" onClick={() => w.patch({ tutorial: false })}>
        <IconX />
      </button>
    </div>
  );
}

function Activity({ w }: { w: WorldState }) {
  const { pose, race, heading } = w.hud;
  if (!race) return null;
  const next = circuit[race.index];
  const direction = heading - Math.atan2(next.x - pose.x, next.z - pose.z);
  return (
    <div className="mw-race mw-glass">
      <span style={{ transform: "rotate(" + direction + "rad)" }}>↑</span>
      <strong>{displayTime(race.elapsed)}</strong> Gate {race.index + 1} / {circuit.length}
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
  const { canvas } = w;
  const { pose } = w.hud;
  const inside = w.studios.find((s) => s.slug === pose.room);
  const ride = rides.find((r) => r.mode === pose.mode);
  const Vehicle = pose.mode === "walk" ? IconCar : (ride?.icon ?? IconCar);
  const chat = w.messages.at(-1);
  return (
    <main className="mw" data-racing={!!w.hud.race} aria-label="Marcel World">
      <canvas
        className="mw-scene"
        ref={canvas}
        tabIndex={0}
        aria-label="Port Marcel. Move with WASD or arrows, drag to look around. M opens map, Escape opens menu."
      />
      {w.panel === "furnish" && inside?.mine ? (
        <Decorator key={inside.slug} w={w} studio={inside} />
      ) : (
        <>
          {w.failed && (
            <div className="mw-unavailable">
              <p>3D view unavailable. You can still browse projects on the map.</p>
              <button className="mw-primary" onClick={() => w.setPanel("map")}>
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
              <button className="mw-count mw-glass" onClick={() => w.setPanel("games")} title="City stars">
                <IconStarFilled size={16} />
                {w.progress.collected.length} / {souvenirs.length}
              </button>
            </div>
            <nav className="mw-cluster" aria-label="World navigation">
              <button
                className="mw-icon mw-glass"
                title="Search projects (M)"
                aria-label="Search projects"
                onClick={() => w.setPanel("map")}
              >
                <IconSearch />
              </button>
              <button
                className="mw-primary"
                onClick={() => {
                  w.setSelected("");
                  w.setPanel("design");
                }}
              >
                <IconPlus size={18} />
                Add project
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
                onClick={() => w.setPanel("map")}
                aria-label="World map"
                title="World map (M)"
              >
                <MapArt w={w} full={false} />
                <span>N</span>
              </button>
              <button className="mw-place mw-glass" onClick={() => w.setPanel("map")}>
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
            <button onClick={() => w.setPanel("gestures")} aria-label="Emotes" title="Emotes (E)">
              <IconDots />
            </button>
          </div>
          <div className="mw-side">
            {pose.mode !== "walk" && (
              <button
                className="mw-speed mw-glass"
                onClick={() => w.runtime()?.ride("walk")}
                title="Return to walking"
              >
                {Math.round(Math.abs(pose.speed) * 3.6)} km/h <IconX size={16} />
              </button>
            )}
            {!inside && (
              <button
                className="mw-icon mw-glass"
                aria-label="Switch camera"
                aria-pressed={w.hud.first}
                title="Switch camera (F)"
                onClick={() => {
                  w.runtime()?.camera();
                  w.focus();
                }}
              >
                <IconCamera />
              </button>
            )}
            <button
              className="mw-icon mw-glass"
              aria-label="Online players"
              title="Online players"
              onClick={() => w.setPanel("people")}
            >
              <IconUsers />
            </button>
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
