import { useEffect, useEffectEvent, useRef, type PointerEvent } from "react";
import {
  IconArrowBigUp,
  IconCar,
  IconPlaneTilt,
  IconRun,
  IconSkateboard,
  IconSpeedboat,
  IconWalk,
} from "@tabler/icons-react";
import type { WorldState } from "@/hooks/use-world";
import type { Pose } from "@/lib/world/types";

export const rides = [
  { mode: "walk", label: "Walk", icon: IconWalk },
  { mode: "skate", label: "Skate", icon: IconSkateboard },
  { mode: "car", label: "Drive", icon: IconCar },
  { mode: "boat", label: "Boat", icon: IconSpeedboat },
  { mode: "glide", label: "Glide", icon: IconPlaneTilt },
] as const;

export function ride(w: WorldState, mode: Pose["mode"]) {
  w.runtime()?.ride(mode);
  w.close();
  if (mode === "glide")
    w.toast(
      matchMedia("(pointer: coarse)").matches
        ? "Push forward to fly. Tap the speed to land."
        : "W to fly · A and D to steer · 1 to land",
    );
  if (mode === "car") w.toast("Steer with A and D. Space brakes.");
  if (mode === "boat") w.toast("Choose Walk to return to the harbour.");
}

export function useShortcuts(w: WorldState) {
  const press = useEffectEvent((e: KeyboardEvent) => {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || w.panel) return;
    if (e.target instanceof HTMLElement && e.target.closest("input,textarea,select,[contenteditable]")) return;
    if (e.target instanceof HTMLButtonElement && e.code === "Enter") return;
    if (w.progress.tutorial && /^(Key[WASD]|Arrow)/.test(e.code)) w.patch({ tutorial: false });
    switch (e.code) {
      case "KeyP":
        e.preventDefault();
        void w.snapshot();
        break;
      case "KeyM":
        e.preventDefault();
        w.setPanel("map");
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
      <button aria-label="Jump" onPointerDown={() => w.runtime()?.controls.hop()}>
        <IconArrowBigUp />
      </button>
    </div>
  );
}
