import { defaultFurniture, footprint } from "../interior/furniture"
import { blend } from "../interior/materials"
import { objects } from "../interior/objects"
import { neighbourhoods, plotsPerNeighbourhood, type Lot } from "../layout"
import type { Furniture, Studio } from "../types"
import { accent } from "./facades"
import { Batch } from "./shapes"

export const studioScale = 0.818
export const deckHeight = 0.1
const porcelain = "#fffaf2"
const wood = "#c4976e"
const slate = "#394d52"
const sample: Furniture[] = [
  { kind: "desk", x: -3.75, z: -2.75, turn: 0 },
  { kind: "chair", x: -3.75, z: -1, turn: 2 },
  { kind: "plant", x: 4.75, z: -3.75, turn: 0 },
]

export function openPlot(slot: number) {
  const area = neighbourhoods[Math.floor(slot / plotsPerNeighbourhood)]
  if (!area) return false
  return area.id === "creative" ? slot % plotsPerNeighbourhood < 14 : slot % 10 < 4
}

export function frame(b: Batch, slot: number, tint: string, occupied: boolean) {
  const district = neighbourhoods[Math.floor(slot / plotsPerNeighbourhood)].id
  const club = district === "ai"
  const marina = district === "opensource"
  const wall = club ? "#494963" : blend(tint, porcelain, 0.84)
  const trim = club ? "#afa2ee" : marina ? "#599093" : blend(tint, porcelain, 0.24)
  const tile = occupied ? ["#e7c79e", "#ebcfac"] : ["#e6dcca", "#ebe0cd"]
  b.box(0, -0.11, 0, 12.5, 0.21, 10.62, wood)
  for (let i = 0; i < 16; i++) b.box(i * 0.78 - 5.85, 0, 0, 0.776, 0.025, 10.4, tile[i % 2])
  b.box(0, 2.4, -5.06, 12.5, 4.8, 0.24, wall)
  b.box(0, 4.82, -5.06, 12.5, 0.14, 0.38, trim)
  b.box(0, 4.11, -4.86, 9.7, 1.37, 0.18, porcelain)
  b.box(0, 1.87, -4.86, 5.82, 3.04, 0.18, slate)
  b.box(4.57, 1.83, -4.86, 1.39, 2.37, 0.18, wood)
  b.box(0, 0.13, -4.88, 12.17, 0.24, 0.19, wood)
  for (const side of [-1, 1]) {
    const x = 6.07 * side
    b.box(x, 1.57, -3.22, 0.26, 3.19, 3.6, wall)
    b.box(x, 3.21, -3.22, 0.32, 0.13, 3.68, trim)
    b.box(x, 0.82, 1.9, 0.26, 1.68, 6.65, wall)
    b.box(x, 1.69, 1.9, 0.32, 0.13, 6.7, trim)
    b.box(x, 0.11, 0, 0.34, 0.22, 10.42, wood)
    b.box(x, 0.85, 5.14, 0.38, 1.7, 0.2, wood)
    if (club) b.shape("glow", x, 1.79, 1.9, 0.14, 0.07, 6.65, side > 0 ? "#ffacda" : "#73e4ff")
    if (marina) b.column(x, 1.02, 5.15, 0.42, 2.04, "#92715d")
    if (district === "games") {
      for (let i = 0; i < 5; i++) b.box(x, 0.35 + i * 0.26, 5.26, 0.38, 0.26, 0.08, i % 2 ? slate : porcelain)
    }
    b.box(side * 5.62, 4.31, -4.59, 0.062, 0.07, 0.89, slate)
    b.column(side * 5.62, 4, -4.19, 0.05, 0.65, slate)
    b.shape("taper", side * 5.62, 3.55, -4.19, 0.62, 0.33, 0.62, trim)
    b.shape("glow", side * 5.62, 3.39, -4.19, 0.35, 0.14, 0.35, "#fff4c8")
  }
}

function furnish(b: Batch, pieces: Furniture[], tint: string) {
  for (const item of pieces) {
    const color = item.color ?? tint
    const size = item.scale ?? 1
    if (item.kind !== "rug") {
      const { w, d } = footprint(item)
      b.place(item.x, 0, item.z, 0)
      b.box(0, 0.017, 0, w * 1.03, 0.005, d * 1.03, "#d3b996")
    }
    b.place(item.x, 0.02, item.z, (-item.turn * Math.PI) / 2)
    if (item.kind === "rug") {
      b.box(0, 0.006, 0, 4.5 * size, 0.01, 3.7 * size, color)
      b.box(0, 0.013, 0, 4.25 * size, 0.003, 3.45 * size, blend(color, porcelain, 0.56))
      continue
    }
    const piece = new Batch()
    objects[item.kind](piece, color)
    b.append(piece, size)
  }
}

export function pavilion(street: Batch, lot: Lot, project: Studio | undefined) {
  street.place(lot.x, deckHeight, lot.z, lot.dir === 1 ? 0 : Math.PI)
  const b = new Batch()
  const tint = project?.color ?? blend(accent(lot.slot), porcelain, 0.42)
  frame(b, lot.slot, tint, !!project)
  if (project) {
    b.box(0, 0.023, 4.74, 2.85, 0.02, 0.9, tint)
    for (const s of [-1, 1]) b.box(0.22 * s, 0.042, 4.74, 0.54, 0.015, 0.095, porcelain, -0.52 * s)
  }
  if (project?.status === "active") {
    b.box(4.06, 1.06, 5.32, 3.98, 0.65, 0.18, slate)
    for (const x of [2.51, 5.61]) b.box(x, 0.43, 5.32, 0.12, 0.86, 0.12, wood)
  }
  furnish(b, project ? (project.furniture ?? defaultFurniture) : sample, tint)
  street.append(b, studioScale)
}
