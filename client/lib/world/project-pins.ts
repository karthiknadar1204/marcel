import { CanvasTexture, Group, Sprite, SpriteMaterial, SRGBColorSpace, type Scene, type Raycaster } from "three";
import { lots } from "./layout";
import type { Pose, Studio } from "./types";

function pin() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.shadowColor = "#0005";
  ctx.shadowBlur = 9;
  ctx.shadowOffsetY = 5;
  ctx.beginPath();
  ctx.roundRect(14, 8, 100, 86, 29);
  ctx.fill();
  ctx.shadowBlur = ctx.shadowOffsetY = 0;
  ctx.beginPath();
  ctx.moveTo(44, 88);
  ctx.lineTo(64, 110);
  ctx.lineTo(84, 88);
  ctx.fill();
  ctx.fillStyle = "#14786b";
  for (const x of [40, 68])
    for (const y of [27, 55]) {
      ctx.beginPath();
      ctx.roundRect(x, y, 20, 20, 5);
      ctx.fill();
    }
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  return new SpriteMaterial({ map, depthWrite: false, transparent: true });
}

export function projectPins(scene: Scene) {
  const material = pin();
  const group = new Group();
  scene.add(group);
  const pins = lots.map((l) => {
    const sprite = new Sprite(material);
    sprite.position.set(l.x, 5.1, l.z + l.dir * 5.54);
    sprite.scale.setScalar(1.28);
    sprite.userData.slot = l.slot;
    group.add(sprite);
    return sprite;
  });
  const enabled = new Set<number>();
  return {
    assign(local: Studio[]) {
      enabled.clear();
      for (const s of local) enabled.add(s.slot);
    },
    pick(ray: Raycaster) {
      return ray.intersectObjects(pins).find((hit) => hit.object.visible)?.object.userData.slot as
        | number
        | undefined;
    },
    update(pose: Pose, t: number) {
      for (const [i, sprite] of pins.entries()) {
        const d = Math.hypot(sprite.position.x - pose.x, sprite.position.z - pose.z);
        sprite.visible = enabled.has(i) && d > 4 && d < 39 && pose.y < 14;
        if (!sprite.visible) continue;
        sprite.position.y = 5.2 + 0.085 * Math.sin(t * 2.3 + i);
        sprite.scale.setScalar(Math.max(0.82, Math.min(1.75, 0.068 * d)));
      }
    },
    dispose() {
      group.removeFromParent();
      material.map?.dispose();
      material.dispose();
    },
  };
}
