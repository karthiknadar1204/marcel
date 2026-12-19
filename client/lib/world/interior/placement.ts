import { footprint } from "./furniture";
import type { Furniture } from "../types";

export function placementIssue(item: Furniture, items: Furniture[], index: number) {
  const { x, z, w, d } = footprint(item);
  if (Math.abs(x) + w / 2 > 5.8 || Math.abs(z) + d / 2 > 4.8) return "Keep the whole piece inside the walls.";
  if (item.kind !== "rug" && Math.abs(x) < 0.75 + w / 2 && z + d / 2 > 0) return "Keep the entrance clear.";
  const collision = items.some((other, i) => {
    if (i === index || (item.kind === "rug") !== (other.kind === "rug")) return false;
    const box = footprint(other);
    return Math.abs(x - box.x) < (w + box.w) / 2 && Math.abs(z - box.z) < (d + box.d) / 2;
  });
  return collision ? "That spot is occupied. Try another." : "";
}

export function emptySpot(piece: Furniture["kind"] | Furniture, items: Furniture[]) {
  const template = typeof piece === "string" ? { kind: piece, turn: 0 } : piece;
  if (items.length >= 24) return;
  for (let r = 0; r <= 26; r++) {
    for (let i = -r; i <= r; i++) {
      for (let j = -r; j <= r; j++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
        for (const turn of [template.turn, (template.turn + 1) % 4]) {
          const item = { ...template, x: j / 4, z: i / 4 - 1.75, turn };
          if (!placementIssue(item, items, -1)) return item;
        }
      }
    }
  }
}
