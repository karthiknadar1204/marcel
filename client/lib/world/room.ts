import { Color, PerspectiveCamera, Scene, type Group, type Raycaster } from "three";
import { createInterior } from "./interior";
import { clamp } from "./motion";
import type { Furniture, Pose, Studio } from "./types";

export function studioRoom() {
  const scene = new Scene();
  const lens = new PerspectiveCamera(44, 1, 0.1, 200);
  let inside: ReturnType<typeof createInterior> | null = null;
  let signature = "";
  let editing = false;

  function prepare(studio: Studio | undefined) {
    const next = studio
      ? JSON.stringify([
          studio.slug,
          studio.name,
          studio.color,
          studio.description,
          studio.banner,
          studio.furniture,
        ])
      : "";
    if (signature === next) return inside?.obstacles ?? null;
    signature = next;
    inside?.dispose();
    inside = null;
    if (studio) {
      scene.background = new Color("#d9e9ea").lerp(new Color(studio.color), 0.13);
      inside = createInterior(scene, studio);
    }
    return inside?.obstacles ?? null;
  }

  return {
    scene,
    lens,
    prepare,
    targetsDisplay(ray: Raycaster) {
      return !editing && !!inside && ray.intersectObject(inside.panel).length > 0;
    },
    attach(player: Group, peers: Group) {
      scene.add(player, peers);
    },
    edit(value: boolean) {
      editing = value;
    },
    layout(items: Furniture[]) {
      inside?.layout(items);
    },
    update(t: number, dt: number, p: Pose, width: number, height: number, zoom: number) {
      const compact = width <= 680;
      const w = editing && !compact ? width - 390 : width;
      const h = editing && compact ? height * 0.45 : height;
      const extent = Math.max(1, (1.24 * h) / w);
      const distance = extent * (editing ? 1.03 : clamp(zoom, 0.65, 1.45));
      const horizontal = editing ? 0 : p.x * 0.16;
      lens.position.set(horizontal, 1 + 8.5 * distance, 14.6 * distance);
      lens.lookAt(horizontal, 1, 0);
      lens.setViewOffset(w, h, 0, 0, width, height);
      inside?.update(t, dt);
    },
    dispose() {
      inside?.dispose();
    },
  };
}
