import { Competition } from "./competition";
import { useEffect, useRef, useState } from "react";
import { IconArrowUpRight, IconChevronRight, IconX } from "@tabler/icons-react";
import Link from "next/link";
import type { WorldState } from "@/hooks/use-world";
import { displayTime, souvenirs } from "@/lib/world/activities";
import { spawn } from "@/lib/world/layout";
import { openSocialAuth } from "@/lib/social-auth";
import { StudioForm, StudioDetails } from "./studio";
import { Fishing } from "./fishing";
import { AvatarEditor } from "./avatar";
import { Directory } from "./map";
import { ride, rides, launchStunts } from "./controls";
import { airport } from "@/lib/world/geography";

const titles = {
  leaderboard: "Weekly leaderboard",
  hall: "Hall of Fame",
  map: "World map",
  avatar: "Your avatar",
  studio: "Project studio",
  design: "Your studio",
  games: "Activities",
  chat: "District chat",
  rides: "Choose a ride",
  menu: "Marcel World",
  people: "Online players",
  gestures: "Emotes",
  fish: "Pier fishing",
};

function ControlsPanel({ w }: { w: WorldState }) {
  const { progress: p } = w;
  const [busy, setBusy] = useState(false);
  async function login() {
    setBusy(true);
    sessionStorage.setItem("marcel:world:publish", "yes");
    try {
      await openSocialAuth("google", "/world", "/world");
    } catch {
      setBusy(false);
      w.toast("Google sign-in unavailable. Please retry.");
    }
  }
  return (
    <>
      <div className="mw-stack">
        {w.me ? (
          <Link className="mw-row" href={"/" + w.me.workspaceSlug}>
            <span>
              {w.me.name}
              <small>Return to workspace</small>
            </span>
            <IconArrowUpRight />
          </Link>
        ) : (
          <button className="mw-primary" disabled={busy} onClick={login}>
            Sign in with Google
          </button>
        )}
        <button className="mw-row" onClick={() => w.patch({ night: !p.night })}>
          Lighting <b>{p.night ? "Dusk" : "Day"}</b>
        </button>
        <button
          className="mw-row"
          onClick={() => {
            w.sound()?.toggle(p.muted);
            w.patch({ muted: !p.muted });
          }}
        >
          City radio <b>{p.muted ? "Off" : "On"}</b>
        </button>
        {!w.failed && (
          <button
            className="mw-row"
            onClick={() => {
              void w.snapshot();
              w.close();
            }}
          >
            Save photo<kbd>P</kbd>
          </button>
        )}
        <button
          className="mw-row"
          onClick={() => {
            w.go(spawn);
          }}
        >
          Return to Fountain Square
          <IconChevronRight />
        </button>
        <button className="mw-row" onClick={() => w.openMap("Projects")}>
          Find a project
          <IconChevronRight />
        </button>
        <button className="mw-row" onClick={() => w.setPanel("hall")}>
          Hall of Fame
          <IconChevronRight />
        </button>
        <button className="mw-row" onClick={() => w.openMap("Mine")}>
          My studios
          <IconChevronRight />
        </button>
        <button className="mw-row" onClick={() => w.openMap("Places")}>
          Explore the regional map
          <IconChevronRight />
        </button>
      </div>
      <h3>Controls</h3>
      <div className="mw-keys">
        {[
          "WASD / arrows",
          "Move and steer",
          "Shift",
          "Run or boost",
          "Space",
          "Jump · press again in air to flip",
          "B",
          "Brake",
          "E",
          "Take a car, exit a ride or enter a studio",
          "Q / C",
          "Climb / descend",
          "Drag / scroll",
          "Look around or zoom",
          "1  2  3  4  5",
          "Walk, skate, drive, boat, glide",
          "L",
          "Weekly leaderboard",
          "M",
          "Map",
          "Z",
          "Isometric or third person",
          "F",
          "Toggle first person",
          "+ / –",
          "Zoom in or out",
          "6  7  8",
          "Plane, helicopter, surf",
          "Enter / T",
          "Chat or emotes",
          "Esc",
          "Menu or close",
        ].map((k) => (
          <span key={k}>{k}</span>
        ))}
      </div>
      <p>
        {w.hud.fps} FPS · {w.me ? "Account progress" : "Saved on this browser"} ·{" "}
        {w.online ? "Connected" : "Solo mode"}
      </p>
      {w.offline && (
        <button className="mw-secondary" onClick={w.refresh}>
          Reconnect projects
        </button>
      )}
    </>
  );
}

function Chat({ w }: { w: WorldState }) {
  const [text, setText] = useState("");
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [w.messages]);
  return (
    <>
      <p>
        {w.online
          ? "Visible to players in this " +
            (w.hud.pose.room ? "studio" : "district") +
            ". Messages disappear on refresh."
          : "Reconnecting to chat…"}
      </p>
      <div className="mw-chat">
        {w.messages.map((msg, i) => (
          <div key={i}>
            <strong>{msg.name}</strong> {msg.text}
          </div>
        ))}
        <div ref={end} />
      </div>
      <form
        className="mw-line"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim() && w.send(text.trim())) setText("");
        }}
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={200}
          aria-label="Message"
          placeholder="Write a message"
        />
        <button className="mw-primary" disabled={!text.trim() || !w.online}>
          Send
        </button>
      </form>
    </>
  );
}

function Panel({ w }: { w: WorldState }) {
  const { panel, progress: p } = w;
  switch (panel) {
    case "leaderboard":
    case "hall":
      return <Competition w={w} />;
    case "studio":
      return <StudioDetails w={w} />;
    case "design":
      return <StudioForm w={w} />;
    case "fish":
      return <Fishing w={w} />;
    case "avatar":
      return <AvatarEditor w={w} />;
    case "menu":
      return <ControlsPanel w={w} />;
    case "map":
      return <Directory w={w} />;
    case "chat":
      return <Chat w={w} />;
    case "people":
      return (
        <>
          <p>
            {w.hud.pose.room ? "In this studio" : "District " + (w.hud.pose.district + 1)} ·{" "}
            {w.online ? "Live" : "Reconnecting"}
          </p>
          <div className="mw-row">
            {p.profile.name}
            <small>You</small>
          </div>
          {w.people.map((player) => (
            <div key={player.id} className="mw-row">
              <span>{player.profile.name}</span>
              <button className="mw-secondary" onClick={() => w.mute(player.id)}>
                Mute
              </button>
              <button className="mw-secondary" onClick={() => w.go({ ...player.pose, x: player.pose.x + 1 })}>
                Join
              </button>
            </div>
          ))}
        </>
      );
    case "games":
      return (
        <>
          <button className="mw-row" onClick={() => w.go({ ...spawn, ...airport, district: w.hud.pose.district })}>
            <span>
              Marcel Airport<small>Visit the terminal, runway and helipad</small>
            </span>
            <IconChevronRight />
          </button>
          <button
            className="mw-row"
            onClick={() => {
              w.runtime()?.startRace(true);
              w.close();
            }}
          >
            <span>
              Air circuit
              <small>
                {p.flightBest
                  ? "Best flight · " + displayTime(p.flightBest)
                  : "Hold forward to take off and fly through 9 rings"}
              </small>
            </span>
            <IconChevronRight />
          </button>
          <button className="mw-row" onClick={() => launchStunts(w, "skate")}>
            <span>
              Stunt park
              <small>
                {p.stuntBest
                  ? "Best trick · " + p.stuntBest + " pts"
                  : "Skate up a ramp and jump in the air to flip"}
              </small>
            </span>
            <IconChevronRight />
          </button>
          <button className="mw-row" onClick={() => launchStunts(w, "car")}>
            <span>
              Car jumps<small>Drive the ramps and roll in midair</small>
            </span>
            <IconChevronRight />
          </button>
          <button className="mw-row" onClick={() => ride(w, "surf")}>
            <span>
              Surf beach<small>Carve through waves and jump off the crest</small>
            </span>
            <IconChevronRight />
          </button>
          <button
            className="mw-row"
            onClick={() => {
              w.runtime()?.startRace();
              w.close();
            }}
          >
            <span>
              Coastal circuit
              <small>
                {p.best ? "Best lap · " + displayTime(p.best) : "Drive through 13 gates against the clock"}
              </small>
            </span>
            <IconChevronRight />
          </button>
          <button
            className="mw-row"
            onClick={() => {
              w.runtime()?.ride("boat");
              w.setPanel("fish");
            }}
          >
            <span>
              Pier fishing<small>{p.fish} caught · Travel to the harbour</small>
            </span>
            <IconChevronRight />
          </button>
          <h3>
            City stars · {p.collected.length} of {souvenirs.length}
          </h3>
          <p>Walk, drive or sail through the gold stars on your map.</p>
          <div className="mw-badges">
            {souvenirs.map((s, i) => (
              <span key={s.name} data-earned={p.collected.includes(i)}>
                {s.name}
              </span>
            ))}
          </div>
        </>
      );
    case "rides":
      return (
        <>
          {rides.map((r, i) => (
            <button key={r.mode} className="mw-row" onClick={() => ride(w, r.mode)}>
              <r.icon />
              <span>{r.label}</span>
              <kbd>{i + 1}</kbd>
            </button>
          ))}
          <p>Walk up to a parked car or stop a driver and select Take car. Press E or tap Exit car to park it.</p>
        </>
      );
    case "gestures":
      return (
        <>
          {(["wave", "dance", "sit", "cheer"] as const).map((action) => (
            <button
              className="mw-row"
              key={action}
              onClick={() => {
                w.runtime()?.act(action);
                w.close();
              }}
            >
              {action[0].toUpperCase() + action.slice(1)}
              <IconChevronRight />
            </button>
          ))}
          <p>Move to stop an emote.</p>
        </>
      );
  }
}

export function Panels({ w }: { w: WorldState }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { panel, close } = w;
  useEffect(() => {
    const el = dialog.current;
    if (!panel || !el) return;
    el.showModal();
    el.scrollTop = 0;
    if ((panel === "map" && !matchMedia("(pointer: coarse)").matches) || panel === "chat")
      el.querySelector<HTMLInputElement>("input:not([type=file])")?.focus();
    return () => el.close();
  }, [panel]);
  if (!panel || panel === "furnish") return null;
  return (
    <dialog
      className={"mw-panel mw-" + panel + "-panel"}
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === dialog.current) close();
      }}
      aria-labelledby="world-heading"
    >
      <div>
        <div className="mw-panel-top">
          <h2 id="world-heading">{panel === "chat" && w.hud.pose.room ? "Studio chat" : titles[panel]}</h2>
          <button className="mw-icon" onClick={close} aria-label="Close">
            <IconX />
          </button>
        </div>
        <div className="mw-body">
          <Panel w={w} />
          {w.notice && (
            <p role="status" className="mw-feedback">
              {w.notice}
            </p>
          )}
        </div>
      </div>
    </dialog>
  );
}
