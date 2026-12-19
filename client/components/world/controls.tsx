import { nearAward } from "@/lib/world/awards";
import { useEffect, useEffectEvent, useRef, type PointerEvent } from "react";
import {
  IconArrowBigUp,
  IconCar,
  IconPlaneTilt,
  IconPlane,
  IconHelicopter,
  IconSwimming,
  IconArrowBigDown,
  IconPlayerPause,
  IconRun,
  IconSkateboard,
  IconSpeedboat,
  IconWalk,
} from "@tabler/icons-react";
import type { WorldState } from "@/hooks/use-world";
import { boardingPoint, isAircraft, stuntStart } from "@/lib/world/geography";
import { nearSlot } from "@/lib/world/engine";
import { landmarkAt, lots } from "@/lib/world/layout";
import { isPreview } from "@/lib/world/directory";
import type { Pose } from "@/lib/world/types";

export const rides = [
  { mode: "walk", label: "Walk", icon: IconWalk },
  { mode: "skate", label: "Skate", icon: IconSkateboard },
  { mode: "car", label: "Drive", icon: IconCar },
  { mode: "boat", label: "Boat", icon: IconSpeedboat },
  { mode: "glide", label: "Glide", icon: IconPlaneTilt },
  { mode: "plane", label: "Plane", icon: IconPlane },
  { mode: "helicopter", label: "Helicopter", icon: IconHelicopter },
  { mode: "surf", label: "Surf", icon: IconSwimming },
] as const;

export const exits = {
  walk: "",
  car: "Exit car",
  skate: "Get off",
  glide: "Land",
  boat: "Go ashore",
  surf: "Go ashore",
  plane: "Exit plane",
  helicopter: "Exit helicopter",
};
export function ride(w: WorldState, mode: Pose["mode"]) {
  const game = w.runtime();
  if (!game) return;
  game.ride(mode);
  w.patch({ pose: { ...game.motion.pose }, tutorial: false });
  w.close();
  const touch = matchMedia("(pointer: coarse)").matches;
  const instructions = {
    walk: "",
    car: touch ? "Use the stick to drive. Tap ↑ to jump." : "W to drive · Space to hop · B to brake",
    glide: touch ? "Push forward to fly" : "W to fly · A and D to steer",
    plane: touch
      ? "Hold forward down the runway for takeoff"
      : "Hold W for takeoff · A and D to bank · Q / C for altitude",
    helicopter: touch ? "Hold ↑ to lift off. Use the stick to fly." : "Q to lift off · C to descend · WASD to fly",
    skate: touch ? "Tap ↑ again in the air to flip" : "Space to jump · Space again to flip",
    boat: "Choose Go ashore to return to the harbour",
    surf: touch ? "Ride the waves and tap ↑ twice for a flip" : "W to surf · A and D to carve · Space to jump",
  };
  w.toast(instructions[mode]);
}
export function launchStunts(w: WorldState, mode: "skate" | "car") {
  w.go({ ...stuntStart, mode, district: w.hud.pose.district });
  w.toast(
    matchMedia("(pointer: coarse)").matches
      ? "Ride up the ramp and tap ↑ in midair"
      : "Ride up the ramp · Space in the air to flip · A or D to roll",
  );
}
export function interact(w: WorldState) {
  const pose = w.runtime()?.motion.pose ?? w.hud.pose;
  if (pose.mode !== "walk") {
    ride(w, "walk");
    return;
  }
  if (pose.room) {
    const studio = w.studios.find((s) => s.slug === pose.room);
    if (studio) w.openStudio(studio);
    return;
  }
  if (w.runtime()?.takeCar()) {
    w.patch({ pose: { ...w.runtime()!.motion.pose }, tutorial: false });
    w.focus();
    w.toast("Drive with WASD · B to brake · E to get out");
    return;
  }
  const award = nearAward(pose);
  if (award) {
    w.setPanel(award === "hall" ? "hall" : "leaderboard");
    return;
  }
  const slot = nearSlot(pose);
  if (slot !== undefined) {
    const studio = w.studios.find((s) => s.slot === slot + pose.district * lots.length);
    if (studio) {
      if (isPreview(studio) && studio.hosted) w.openStudio(studio);
      else w.enter(studio);
      return;
    }
    w.designAt(slot + pose.district * lots.length);
    return;
  }
  const place = landmarkAt(pose);
  if (place) {
    w.setPanel(place.panel);
    return;
  }
  board(w, boardingPoint(pose));
}

export function board(w: WorldState, boarding: ReturnType<typeof boardingPoint>) {
  if (boarding === "airport") {
    w.setPanel("rides");
    return;
  }
  if (boarding === "stunts") {
    launchStunts(w, "skate");
    return;
  }
  if (boarding) ride(w, boarding);
  else w.setPanel("gestures");
}

export function useShortcuts(w: WorldState) {
  const press = useEffectEvent((e: KeyboardEvent) => {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || w.panel) return;
    if (e.target instanceof HTMLElement && e.target.closest("input,textarea,select,[contenteditable]")) return;
    if (e.target instanceof HTMLButtonElement && e.code === "Enter") return;
    if (w.progress.tutorial && /^(Key[WASD]|Arrow)/.test(e.code)) w.patch({ tutorial: false });
    switch (e.code) {
      case "KeyX":
        if (w.hud.pose.mode === "car") w.runtime()?.recover();
        break;
      case "KeyL":
        w.setPanel("leaderboard");
        break;
      case "KeyP":
        e.preventDefault();
        void w.snapshot();
        break;
      case "Slash":
      case "KeyM":
        e.preventDefault();
        w.openMap(
          e.code === "KeyM" && Math.max(Math.abs(w.hud.pose.x), Math.abs(w.hud.pose.z)) > 70
            ? "Places"
            : "Projects",
        );
        break;
      case "KeyZ":
        w.runtime()?.camera(w.hud.cameraMode === "isometric" ? "chase" : "isometric");
        break;
      case "Equal":
      case "Minus":
        w.runtime()?.zoom(e.code === "Equal" ? 1 / 1.2 : 1.2);
        break;
      case "KeyF":
        w.runtime()?.camera();
        break;
      case "KeyG":
        w.setPanel("games");
        break;
      case "KeyV":
        w.setPanel("avatar");
        break;
      case "KeyR":
        w.setPanel("rides");
        break;
      case "KeyE":
        e.preventDefault();
        interact(w);
        break;
      case "KeyT":
        w.setPanel("gestures");
        break;
      case "Escape":
        e.preventDefault();
        w.setPanel("menu");
        break;
      case "Enter":
        e.preventDefault();
        w.setPanel("chat");
        break;
      case "Digit1":
      case "Digit2":
      case "Digit3":
      case "Digit4":
      case "Digit5":
      case "Digit6":
      case "Digit7":
      case "Digit8":
        ride(w, rides[Number(e.code.slice(-1)) - 1].mode);
        break;
    }
  });
  useEffect(() => {
    const listener = (e: KeyboardEvent) => press(e);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);
}

export function Touch({ w }: { w: WorldState }) {
  const flying = isAircraft(w.hud.pose.mode);
  const knob = useRef<HTMLSpanElement>(null);
  function move(e: PointerEvent<HTMLButtonElement>) {
    const controls = w.runtime()?.controls;
    if (!controls || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.x - rect.width / 2;
    const y = e.clientY - rect.y - rect.height / 2;
    const r = Math.max(36, Math.hypot(x, y));
    if (knob.current) knob.current.style.transform = "translate(" + (x / r) * 34 + "px," + (y / r) * 34 + "px)";
    controls.stick(x / r, -y / r);
  }
  return (
    <div className="mw-touch">
      <button
        className="mw-stick"
        aria-label="Movement joystick"
        onPointerDown={(e) => {
          if (w.progress.tutorial) w.patch({ tutorial: false });
          e.currentTarget.setPointerCapture(e.pointerId);
          move(e);
        }}
        onPointerMove={move}
        onLostPointerCapture={() => {
          if (knob.current) knob.current.style.transform = "";
          const controls = w.runtime()?.controls;
          controls?.stick(0, 0);
        }}
      >
        <span ref={knob} />
      </button>
      <button
        className="mw-boost"
        aria-label="Hold to boost"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          w.runtime()?.controls.sprint(true);
        }}
        onLostPointerCapture={() => {
          w.runtime()?.controls.sprint(false);
        }}
      >
        <IconRun />
      </button>
      {flying ? (
        ([1, -1] as const).map((dir) => (
          <button
            key={dir}
            aria-label={dir === 1 ? "Climb" : "Descend"}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              const c = w.runtime()?.controls;
              if (c) c.lift = dir;
            }}
            onLostPointerCapture={() => {
              const c = w.runtime()?.controls;
              if (c) c.lift = 0;
            }}
          >
            {dir === 1 ? <IconArrowBigUp /> : <IconArrowBigDown />}
          </button>
        ))
      ) : (
        <>
          {w.hud.pose.mode === "car" && (
            <button
              aria-label="Brake"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                const c = w.runtime()?.controls;
                if (c) c.braking = true;
              }}
              onLostPointerCapture={() => {
                const c = w.runtime()?.controls;
                if (c) c.braking = false;
              }}
            >
              <IconPlayerPause />
            </button>
          )}
          <button aria-label="Jump" onPointerDown={() => w.runtime()?.controls.hop()}>
            <IconArrowBigUp />
          </button>
        </>
      )}
    </div>
  );
}
