import {
  BufferGeometry,
  LineBasicMaterial,
  LineLoop,
  Color,
  Group,
  Light,
  PerspectiveCamera,
  Plane,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
} from "three";
import { createInterior } from "./interior";
import { footprint } from "./interior/furniture";
import { clamp } from "./motion";
import { lots } from "./layout";
import type { Furniture, Pose, Studio } from "./types";

export function studioRoom(city: Scene) {
  const scene = new Scene();
  const space = new Group();
  const outline = new LineLoop(
    new BufferGeometry().setFromPoints([
      new Vector3(-0.5, 0, -0.5),
      new Vector3(0.5, 0, -0.5),
      new Vector3(0.5, 0, 0.5),
      new Vector3(-0.5, 0, 0.5),
    ]),
    new LineBasicMaterial({ color: 0x00634d, depthTest: false, transparent: true }),
  );
  outline.renderOrder = 20;
  outline.visible = false;
  scene.add(outline);
  const viewDistance = 75;
  const lens = new PerspectiveCamera(44, 1, 0.05, viewDistance);
  const floor = new Plane(new Vector3(0, 1, 0), 0);
  const ray = new Raycaster();
  const eye = new Vector3();
  const look = new Vector3();
  let inside: ReturnType<typeof createInterior> | null = null;
  let signature = "";
  let editing = false;
  let plot = lots[0];
  let spin = -0.49;
  let elevation = 0.73;
  let pieces: Furniture[] = [];

  function arrange() {
    if (!inside) return;
    if (editing) {
      scene.add(space);
      space.position.set(0, 0, 0);
      space.scale.setScalar(1);
      space.rotation.y = 0;
    } else {
      city.add(space);
      space.position.set(plot.x, 0.1, plot.z);
      space.scale.setScalar(0.818);
      space.rotation.y = plot.dir === 1 ? 0 : Math.PI;
    }
    for (const child of inside.root.children) if (child instanceof Light) child.visible = editing;
    space.updateMatrixWorld(true);
  }

  function prepare(studio: Studio | undefined) {
    const next = studio
      ? JSON.stringify([
          studio.slot,
          studio.slug,
          studio.url,
          studio.name,
          studio.description,
          studio.category,
          studio.guide,
          studio.color,
          studio.banner,
          studio.furniture,
        ])
      : "";
    if (signature === next) return inside?.obstacles ?? null;
    signature = next;
    inside?.dispose();
    inside = null;
    space.removeFromParent();
    if (studio) {
      plot = lots[studio.slot % lots.length];
      scene.background = new Color("#eaf0ed").lerp(new Color(studio.color), 0.08);
      inside = createInterior(space, studio);
      arrange();
    }
    return inside?.obstacles ?? null;
  }

  function editorPoint(x: number, y: number) {
    if (!inside || !editing) return null;
    ray.setFromCamera(new Vector2(x, y), lens);
    const hit = ray.ray.intersectPlane(floor, new Vector3());
    if (!hit) return null;
    const nearest = ray.intersectObjects(inside.models.children, true)[0];
    let index = nearest?.object.parent?.userData.piece as number | undefined;
    if (index === undefined)
      index = pieces.findIndex((p) => {
        const box = footprint(p);
        return Math.abs(hit.x - box.x) < box.w / 2 && Math.abs(hit.z - box.z) < box.d / 2;
      });
    return { x: hit.x, z: hit.z, index };
  }
  return {
    lens,
    prepare,
    editorPoint,
    highlight(item: Furniture | undefined) {
      outline.visible = !!item;
      if (!item) return;
      const box = footprint(item);
      outline.scale.set(box.w + 0.14, 1, box.d + 0.14);
      outline.position.set(box.x, 0.065, box.z);
    },
    orbit(dx: number, dy: number) {
      spin = clamp(spin + dx * 0.008, -1.18, 1.18);
      elevation = clamp(elevation + dy * 0.007, 0.36, 1.43);
    },
    get stage() {
      return editing ? scene : city;
    },
    targetDisplay(ray: Raycaster) {
      if (!editing) return inside?.targetDisplay(ray);
    },
    attach(player: Group, peers: Group) {
      space.add(player, peers);
    },
    edit(value: boolean) {
      editing = value;
      spin = -0.49;
      elevation = 0.73;
      arrange();
    },
    layout(items: Furniture[]) {
      pieces = items;
      inside?.layout(items);
    },
    update(t: number, dt: number, p: Pose, width: number, height: number, zoom: number) {
      const compact = width <= 680 && (height > 540 || height >= width);
      const w = editing && !compact ? width - Math.min(390, width * 0.52) : width;
      const h = editing && compact ? height * 0.45 : height;
      if (editing) {
        const distance = Math.max(20.8, (22 * h) / w) * clamp(zoom, 0.68, 1.6);
        eye.set(
          Math.sin(spin) * Math.cos(elevation) * distance,
          1 + Math.sin(elevation) * distance,
          Math.cos(spin) * Math.cos(elevation) * distance,
        );
        look.set(0, 1, 0);
      } else {
        const distance = Math.max(1, Math.min(1.5, (1.16 * h) / w)) * clamp(zoom, 0.62, 1.5);
        const horizontal = p.x * 0.48;
        eye.set(horizontal, 1 + 7.7 * distance, 12.9 * distance + p.z * 0.35);
        look.set(horizontal, 1, p.z * 0.21);
        space.localToWorld(eye);
        space.localToWorld(look);
      }
      lens.far = editing ? Math.max(viewDistance, eye.distanceTo(look) + 12) : viewDistance;
      lens.position.copy(eye);
      lens.lookAt(look);
      lens.setViewOffset(w, h, 0, 0, width, height);
      inside?.update(t, dt);
    },
    dispose() {
      outline.geometry.dispose();
      outline.material.dispose();
      inside?.dispose();
      space.removeFromParent();
    },
  };
}
