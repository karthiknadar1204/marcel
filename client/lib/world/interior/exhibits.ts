import { CanvasTexture, Sprite, SpriteMaterial, SRGBColorSpace, type Group, type Object3D, type Raycaster } from "three";
import type { Furniture } from "../types";
import { onDisplay } from "./furniture";

const heights: Record<Furniture["kind"], number> = {
  arcade: 2.4,
  bed: 1.55,
  bench: 0.71,
  chair: 1.4,
  counter: 1.85,
  desk: 1.9,
  lamp: 2.4,
  pedestal: 2.3,
  plant: 1.6,
  planter: 1.7,
  poster: 2.4,
  rug: 0.1,
  screen: 2.58,
  shelf: 2.34,
  sofa: 1.3,
  speaker: 1.4,
  table: 0.8,
};

function marker(number: number) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 96;
  const ctx = canvas.getContext("2d")!;
  ctx.beginPath();
  ctx.arc(48, 44, 36, 0, Math.PI * 2);
  ctx.fillStyle = "#165c50";
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = "#fffef7";
  ctx.stroke();
  ctx.fillStyle = "#fffef7";
  ctx.font = "bold 44px system-ui";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(number), 48, 44);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  const sprite = new Sprite(new SpriteMaterial({ map, depthWrite: false }));
  sprite.scale.setScalar(0.66);
  return sprite;
}

export function pickDisplay(ray: Raycaster, targets: Object3D[]): "panel" | number | undefined {
  const hit = ray.intersectObjects(targets, true)[0];
  if (!hit) return;
  const { object } = hit;
  return object.userData.exhibit ?? object.parent?.userData.exhibit ?? "panel";
}

export function exhibits(root: Group, models: Group, panel: Object3D) {
  const pins: Sprite[] = [];
  const targets = [panel];
  return {
    targetDisplay(ray: Raycaster) {
      return pickDisplay(ray, targets);
    },
    arrange(items: Furniture[]) {
      let count = 0;
      targets.length = 1;
      items.forEach((item, index) => {
        const object = models.children[index];
        if (!onDisplay(item)) {
          delete object.userData.exhibit;
          if (item.kind === "screen") targets.push(object);
          return;
        }
        const pin = (pins[count] ??= marker(count + 1));
        if (!pin.parent) root.add(pin);
        pin.position.set(item.x, heights[item.kind] * (item.scale ?? 1) + 0.46, item.z);
        pin.userData.exhibit = object.userData.exhibit = count;
        targets.push(pin, object);
        count++;
      });
      for (let i = count; i < pins.length; i++) pins[i].removeFromParent();
    },
    dispose() {
      for (const pin of pins) {
        pin.removeFromParent();
        pin.material.map?.dispose();
        pin.material.dispose();
      }
      pins.length = targets.length = 0;
    },
  };
}
