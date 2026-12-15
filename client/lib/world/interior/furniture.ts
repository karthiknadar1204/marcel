import type { Furniture, Obstacle } from "../types"

export const furnitureOptions = [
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

export function footprint({ x, z, kind, turn }: Furniture): Obstacle {
  const item = furnitureOptions.find(option => option.kind === kind)
  if (!item) throw new Error("Unknown furniture type")
  const { w, d } = item
  return turn % 2 ? { x, z, w: d, d: w } : { x, z, w, d }
}
