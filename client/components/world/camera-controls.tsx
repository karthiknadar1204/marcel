import { useEffect, useRef, useState } from "react";
import {
  IconCamera, IconCheck, IconCube, IconEye, IconHandMove, IconMinus, IconPlus, IconRoute, IconUser,
} from "@tabler/icons-react";
import type { WorldState } from "@/hooks/use-world";
import type { CameraMode } from "@/lib/world/camera";

const cameras = [
  { id: "chase", title: "Third person", Icon: IconUser },
  { id: "isometric", title: "Isometric", Icon: IconCube },
  { id: "first", title: "First person", Icon: IconEye },
] as const;

export function CameraControls({ w }: { w: WorldState }) {
  const [open, setOpen] = useState(false);
  const group = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const active = w.hud.cameraMode;

  useEffect(() => {
    if (!open) return;
    const dismiss = (e: Event) => {
      if (e.target instanceof Node && !group.current?.contains(e.target)) setOpen(false);
    };
    const cancel = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        toggle.current?.focus();
        setOpen(false);
      } else if (e.code !== "Tab" && e.code !== "Enter" && e.code !== "Space") setOpen(false);
    };
    document.addEventListener("pointerdown", dismiss, true);
    document.addEventListener("focusin", dismiss);
    document.addEventListener("keydown", cancel, true);
    return () => {
      document.removeEventListener("pointerdown", dismiss, true);
      document.removeEventListener("focusin", dismiss);
      document.removeEventListener("keydown", cancel, true);
    };
  }, [open]);

  function choose(mode: CameraMode) {
    w.runtime()?.camera(mode);
    setOpen(false);
    w.focus();
  }

  return (
    <div ref={group} className="mw-view">
      <button
        ref={toggle}
        className="mw-icon mw-glass"
        aria-label="Switch camera"
        aria-pressed={w.hud.first}
        aria-expanded={open}
        title="Camera, movement and zoom"
        onClick={() => setOpen(!open)}
      >
        <IconCamera />
      </button>
      {open && (
        <div role="group" aria-label="Camera views" className="mw-views mw-glass">
          {cameras.map(({ id, title, Icon }) => (
            <button key={id} aria-pressed={active === id} onClick={() => choose(id)}>
              <Icon size={17} /> {title} {active === id && <IconCheck size={16} />}
            </button>
          ))}
          {active !== "first" && (
            <>
              <div role="group" aria-label="Camera movement">
                <button
                  title="Turn with routes and vehicles"
                  aria-pressed={w.hud.followCamera}
                  onClick={() => w.runtime()?.setFollow(true)}
                >
                  <IconRoute size={16} /> Follow
                </button>
                <button
                  title="Drag to rotate and keep your angle"
                  aria-pressed={!w.hud.followCamera}
                  onClick={() => w.runtime()?.setFollow(false)}
                >
                  <IconHandMove size={16} /> Free
                </button>
              </div>
              <div>
                <button aria-label="Zoom out" onClick={() => w.runtime()?.zoom(1.2)}>
                  <IconMinus size={16} />
                </button>
                <button onClick={() => w.runtime()?.camera(active)}>Reset view</button>
                <button aria-label="Zoom in" onClick={() => w.runtime()?.zoom(1 / 1.2)}>
                  <IconPlus size={16} />
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
