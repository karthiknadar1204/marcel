import { Vector3, type Camera } from "three";
import { lots } from "./layout";
import type { Pose } from "./types";

type Label = { button: HTMLButtonElement; anchor: Vector3; x: number; y: number; distance: number };

export function projectPins(layer: HTMLElement) {
  const point = new Vector3();
  const labels: Label[] = [];
  const candidates: Label[] = [];
  const shown: Label[] = [];

  function assign() {
    labels.length = 0;
    for (const button of layer.querySelectorAll<HTMLButtonElement>("button[data-slot]")) {
      const lot = lots[Number(button.dataset.slot)];
      const anchor = new Vector3(lot.x, 5.1, lot.z + lot.dir * 5.4);
      labels.push({ button, anchor, x: 0, y: 0, distance: 0 });
    }
  }

  function update(pose: Pose, camera: Camera, width: number, height: number) {
    candidates.length = 0;
    const compact = width < 620;
    const gap = compact ? 118 : 156;
    for (const item of labels) {
      const { anchor } = item;
      const d = (anchor.x - pose.x) ** 2 + (anchor.z - pose.z) ** 2;
      if (d < 17 || d > 46 ** 2) continue;
      point.copy(anchor).project(camera);
      if (point.z < -1 || point.z > 1) continue;
      const screenX = (1 + point.x) * width * 0.5;
      if (screenX < 6 || screenX > width - 6) continue;
      const x = Math.max(gap / 2, Math.min(width - gap / 2, screenX));
      const y = (1 - point.y) * height * 0.5;
      if (y < 94 || y > height - 136) continue;
      item.x = Math.round(x);
      item.y = Math.round(y);
      item.distance = d;
      candidates.push(item);
    }
    candidates.sort((a, b) => a.distance - b.distance);
    shown.length = 0;
    for (const item of candidates) {
      if (shown.some(other => Math.abs(other.x - item.x) < gap && Math.abs(other.y - item.y) < 48)) continue;
      shown.push(item);
      const transform = "translate3d(" + item.x + "px, " + item.y + "px, 0px)";
      if (item.button.style.transform !== transform) item.button.style.transform = transform;
      if (shown.length === (compact ? 2 : 4)) break;
    }
    for (const item of labels) {
      const hidden = !shown.includes(item);
      if (item.button.hidden !== hidden) item.button.hidden = hidden;
    }
  }

  assign();
  return { assign, update };
}
