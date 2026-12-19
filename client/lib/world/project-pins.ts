import { CanvasTexture, Group, Sprite, SpriteMaterial, SRGBColorSpace, type Scene, type Raycaster } from "three";
import { studioLogo } from "./identity";
import { lots } from "./layout";
import type { Pose, Studio } from "./types";

function marker(project: Studio) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fffcf5";
  ctx.shadowColor = "#1d354651";
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 5;
  ctx.beginPath();
  ctx.roundRect(14, 5, 100, 99, 32);
  ctx.moveTo(48, 101);
  ctx.lineTo(80, 101);
  ctx.lineTo(64, 118);
  ctx.fill();
  ctx.shadowBlur = ctx.shadowOffsetY = 0;
  ctx.fillStyle = project.color;
  ctx.fillRect(48, 48, 32, 13);
  ctx.fillRect(58, 38, 12, 33);

  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  const material = new SpriteMaterial({ map, depthWrite: false });
  const sprite = new Sprite(material);
  const lot = lots[project.slot];
  sprite.position.set(lot.x, 2.8, lot.z + lot.dir * 5.5);
  sprite.userData.slot = project.slot;
  const logo = studioLogo(project);
  const image = new Image();
  if (logo) {
    image.decoding = "async";
    image.onload = () => {
      const edge = Math.min(image.width, image.height);
      ctx.beginPath();
      ctx.roundRect(21, 12, 86, 85, 26);
      ctx.clip();
      ctx.fillStyle = "#fffcf5";
      ctx.fillRect(21, 12, 86, 85);
      ctx.drawImage(image, (image.width - edge) / 2, (image.height - edge) / 2, edge, edge, 21, 12, 86, 85);
      map.needsUpdate = true;
    };
    image.src = logo;
  }
  return {
    sprite,
    url: project.url,
    color: project.color,
    banner: project.banner,
    dispose() {
      image.onload = null;
      sprite.removeFromParent();
      map.dispose();
      material.dispose();
    },
  };
}

export function projectPins(scene: Scene) {
  const group = new Group();
  scene.add(group);
  const pins = new Map<number, ReturnType<typeof marker>>();
  let pending = new Map<number, Studio>();
  return {
    assign(studios: Studio[]) {
      const next = new Map(studios.map((s) => [s.slot, s]));
      for (const [slot, pin] of pins) {
        const studio = next.get(slot);
        if (studio?.url === pin.url && studio.color === pin.color && studio.banner === pin.banner) {
          next.delete(slot);
          continue;
        }
        pin.dispose();
        pins.delete(slot);
      }
      pending = next;
    },
    pick(ray: Raycaster) {
      if (!group.visible) return;
      return ray.intersectObjects(group.children).find((hit) => hit.object.visible)?.object.userData.slot as
        | number
        | undefined;
    },
    update(pose: Pose, t: number) {
      group.visible = !pose.room && pose.y < 14;
      if (!group.visible) return;
      for (const [slot, studio] of pending) {
        const lot = lots[slot];
        if ((lot.x - pose.x) ** 2 + (lot.z - pose.z) ** 2 > 50 ** 2) continue;
        const pin = marker(studio);
        pins.set(slot, pin);
        group.add(pin.sprite);
        pending.delete(slot);
      }
      for (const [slot, { sprite }] of pins) {
        const d = Math.hypot(sprite.position.x - pose.x, sprite.position.z - pose.z);
        sprite.visible = d > 4 && d < 43;
        if (!sprite.visible) continue;
        sprite.material.opacity = Math.min(1, (43 - d) / 6, d - 4);
        sprite.position.y = 2.8 + 0.055 * Math.sin(t * 2 + slot);
        sprite.scale.setScalar(Math.max(1.18, Math.min(2.1, 0.081 * d)));
      }
    },
    dispose() {
      group.removeFromParent();
      for (const pin of pins.values()) pin.dispose();
      pending.clear();
      pins.clear();
    },
  };
}
