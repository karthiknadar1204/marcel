import { radioVolume } from "@/lib/world/audio";
import { qualityModes, qualityPreference } from "@/lib/world/viewport";
import { People, QuickReactions } from "./social";
import { Competition, Upvote } from "./competition";
import { useEffect, useRef, useState } from "react";
import { IconArrowUpRight, IconChevronRight, IconX } from "@tabler/icons-react";
import Link from "next/link";
import type { WorldState } from "@/hooks/use-world";
import { Activities } from "./activity-center";
import { spawn } from "@/lib/world/layout";
import { openSocialAuth } from "@/lib/social-auth";
import { SaveProject, StudioForm, StudioDetails } from "./studio";
import { Fishing } from "./fishing";
import { AvatarEditor } from "./avatar";
import { Directory } from "./map";
import { ride, rides } from "./controls";
import { Discovery } from "./discovery";

const titles = {
  discover: "Discover projects",
  leaderboard: "Weekly leaderboard",
  hall: "Hall of Fame",
  map: "World map",
  avatar: "Your avatar",
  studio: "Project studio",
  tour: "Studio tour",
  design: "Your studio",
  collection: "Activities",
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
  const [volume, setVolume] = useState(radioVolume);
  const [quality, setQuality] = useState(qualityPreference);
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
        <Link className="mw-row" href="/world/tv" prefetch={false}>
          World TV <small>Watch the city</small><IconChevronRight />
        </Link>
        {w.hud.pose.mode === "car" && (
          <button className="mw-row" onClick={() => { w.runtime()?.recover(); w.close(); }}>
            Recover car{w.hud.race ? " and end race" : ""}<kbd>X</kbd>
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
        {!p.muted && <label className="mw-volume">
          Volume
          <input type="range" min={0} max={100} value={volume} onChange={e => {
            const next = e.target.valueAsNumber;
            setVolume(next);
            w.sound()?.setVolume(next);
          }}/>
          <output>{volume}%</output>
        </label>}
        <div className="mw-quality" role="group" aria-label="Graphics quality">
          {qualityModes.map(mode => (
            <button key={mode} aria-pressed={mode === quality} onClick={() => {
              setQuality(mode);
              w.runtime()?.setQuality(mode);
            }}>{mode}</button>
          ))}
        </div>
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
          Find a project on the map
          <IconChevronRight />
        </button>
        <button className="mw-row" onClick={() => w.setPanel("discover")}>
          Discover projects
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
          "Click ground",
          "Walk to a destination",
          "X",
          "Recover car and end race",
          "WASD / arrows",
          "Move and steer",
          "Shift",
          "Run or boost",
          "Space",
          "Jump · press again in air to flip",
          "Shift + turn + jump",
          "Corkscrew in midair",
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
      <QuickReactions w={w}/>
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
  const { panel } = w;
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
      return <People w={w} />;
    case "collection":
    case "games":
      return <Activities w={w} />;
    case "discover":
      return <Discovery studios={w.studios} saved={w.progress.saved}
        search={w.discovery} showMap={() => w.openMap("Projects")}
        open={w.failed ? w.openStudio : w.enter}
        controls={s => <><SaveProject studio={s} w={w}/><Upvote studio={s} w={w} compact/></>} />;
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
          <QuickReactions w={w}/>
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
    if (((panel === "map" || panel === "discover") && !matchMedia("(pointer: coarse)").matches) || panel === "chat")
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
