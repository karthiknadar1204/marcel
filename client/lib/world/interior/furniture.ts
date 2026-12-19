import type { Furniture, Obstacle } from "../types"

export const furnitureOptions = [
  { kind: "arcade", name: "Arcade cabinet", w: 1.12, d: 1.12 },
  { kind: "bed", name: "Daybed", w: 2.3, d: 3.1 },
  { kind: "planter", name: "Planter wall", w: 2.8, d: 0.65 },
  { kind: "poster", name: "Framed poster", w: 1.6, d: 0.45 },
  { kind: "screen", name: "Cinema screen", w: 3, d: 0.66 },
  { kind: "speaker", name: "Speaker", w: 0.68, d: 0.68 },
  { kind: "counter", name: "Coffee bar", w: 2.9, d: 1.1 },
  { kind: "bench", name: "Bench", w: 2.4, d: 0.77 },
  { kind: "pedestal", name: "Art pedestal", w: 0.96, d: 0.96 },
  { kind: "desk", name: "Work desk", w: 3, d: 1.3 },
  { kind: "sofa", name: "Sofa", w: 3.4, d: 1.34 },
  { kind: "plant", name: "Plant", w: 1, d: 1 },
  { kind: "shelf", name: "Bookshelf", w: 2.4, d: 0.75 },
  { kind: "lamp", name: "Floor lamp", w: 0.68, d: 0.68 },
  { kind: "table", name: "Coffee table", w: 1.8, d: 0.9 },
  { kind: "rug", name: "Rug", w: 4.5, d: 3.7 },
  { kind: "chair", name: "Office chair", w: 0.92, d: 0.92 },
] satisfies Array<{ kind: Furniture["kind"]; name: string; w: number; d: number }>

export const defaultFurniture: Furniture[] = [
  { kind: "desk", x: -3.5, z: -2, turn: 0 },
  { kind: "chair", x: -3.5, z: -0.5, turn: 2 },
  { kind: "rug", x: 3.5, z: 1, turn: 0 },
  { kind: "sofa", x: 4.75, z: 1, turn: 1 },
  { kind: "table", x: 2.75, z: 1, turn: 1 },
  { kind: "shelf", x: 4, z: -4.25, turn: 0 },
  { kind: "lamp", x: 4.75, z: -1.75, turn: 0 },
  { kind: "plant", x: -5, z: -4, turn: 0 },
  { kind: "plant", x: -5, z: 3.5, turn: 0 },
  { kind: "plant", x: 5, z: 3.75, turn: 0 },
]

export function onDisplay(item: Furniture) {
  return Boolean(item.note || item.url || item.image)
}

export function footprint({ x, z, kind, turn, scale }: Furniture): Obstacle {
  const item = furnitureOptions.find((option) => option.kind === kind)
  if (!item) throw new Error("Unknown furniture type")
  const w = item.w * (scale ?? 1)
  const d = item.d * (scale ?? 1)
  return turn % 2 ? { x, z, w: d, d: w } : { x, z, w, d }
}
