import { Group, type Vector3 } from "three"
import { neighbourhoods, type Neighbourhood } from "../layout"
import type { Obstacle } from "../types"
import { Wayfinding } from "./airport/signs"
import { palm, planter } from "./promenade"
import { corners } from "./squares"
import { Batch, type Shapes } from "./shapes"

const iron = "#23354f"
const ivory = "#fff8ec"
const gold = "#eeba77"
const timber = "#995c44"
const cyan = "#83ebf4"
const pink = "#ed8edf"
const midnight = "#191937"
const swatches = ["#e78d80", "#f1c27c", "#63b9a4", "#8faed9", "#bb82ad"]

function gateway(b: Batch, area: Neighbourhood, dir: number, obstacles: Obstacle[]) {
  const { id, color } = area
  const art = id === "creative"
  const neon = id === "ai"
  const arcade = id === "games"
  const bay = id === "opensource"
  const x = art ? area.x : area.x + dir * 15.5
  const z = art ? area.z - 8.15 : area.z
  const angle = art ? 0 : (-Math.PI / 2) * dir
  const frame = art ? ivory : bay ? timber : neon ? midnight : iron
  const h = art ? 4.71 : 5.6,
    span = art ? 5.74 : 7.49
  b.place(x, 0, z, angle)
  b.box(0, h, 0, 2 * span + 1.26, 1.21, 0.68, frame)
  for (const s of [-1, 1]) {
    const post = span * s
    const dx = art ? x + post : x,
      dz = art ? z : z + s * span
    obstacles.push({ x: dx, z: dz, w: 1.13, d: 1.13 })
    b.box(post, h / 2, 0, 0.68, h + 1.59, 0.72, frame)
    b.box(post, 0.44, 0, 1.12, 0.88, 1.12, frame)
    b.box(post, 0.95, 0, 1.15, 0.14, 1.15, neon ? midnight : gold)
    b.box(post, h + 0.8, 0, 0.98, 0.18, 0.98, bay ? ivory : frame)
    if (neon) {
      const strip = s > 0 ? pink : cyan
      b.shape("glow", post, (h + 1) * 0.5, 0, 0.18, h - 1.22, 0.76, strip)
      b.shape("glow", (s * (span + 0.55)) / 2, h, 0, span + 0.55, 0.19, 0.72, strip)
      b.box(s * 6.88, h, 0, 4.18, 0.35, 0.8, midnight, 0, s * 0.73)
      b.shape("glow", s * 6.88, h, 0, 4.12, 0.1, 0.86, strip, 0, s * 0.73)
    } else if (arcade) {
      for (let j = 0; j < 12; j++) {
        b.box(post, 1.24 + j * 0.41, 0, 0.82, 0.41, 0.82, j % 2 === 0 ? ivory : midnight)
        b.shape("glow", s * (0.28 + j * 0.55), h - 1.13, 0, 0.22, 0.2, 0.28, gold)
      }
      b.box(post, h + 1.44, 0, 0.33, 1.52, 0.33, midnight)
      b.shape("rock", post, h + 2.43, 0, 1.78, 1.78, 1.78, "#ee4544")
      b.shape("glow", post - 0.25, h + 2.79, 0, 0.36, 0.24, 1.49, "#ffb273")
    } else if (bay) {
      b.column(post, h + 1.5, 0, 0.21, 2.41, ivory)
      b.box(post + s * 0.81, h + 2.16, 0, 1.68, 0.89, 0.12, color)
      b.box(post + s * 0.81, h + 2.16, 0, 1.69, 0.19, 0.18, ivory)
      b.box(post - s * 0.85, h - 1.41, 0, 0.25, 3.39, 0.33, timber, 0, s * -0.65)
      for (const y of [1.4, 1.68, 4.6]) b.box(post, y, 0, 0.73, 0.1, 0.79, ivory)
    } else if (art) {
      for (let j = 0; j < 6; j++) b.box(post, 1.35 + j * 0.58, 0, 0.79, 0.58, 0.8, swatches[(j + s + 1) % 5])
      b.shape("rock", post, h + 1.15, 0, 1.15, 1.15, 1.15, s === 1 ? color : gold)
    } else {
      for (let j = -1; j <= 1; j++) b.box(post + j * 0.23, h / 2 + 0.58, 0, 0.09, h - 0.77, 0.79, gold)
      b.box(post - s * 0.73, h - 1.08, 0, 0.31, 2.2, 0.34, iron, 0, (-s * Math.PI) / 4)
    }
  }
  const w = art ? 10.63 : 12.4
  const d = art ? 1.51 : 1.84
  b.box(0, h, 0, w + 0.38, d + 0.38, 0.81, frame)
  b.shape("glow", 0, h + (d + 0.38) / 2, 0, w + 0.36, 0.09, 0.85, neon ? pink : gold)
  b.shape("glow", 0, h - (d + 0.38) / 2, 0, w + 0.36, 0.09, 0.85, neon ? cyan : ivory)
  b.place(0, 0, 0, 0)
  return {
    x,
    z,
    angle,
    width: w,
    height: d,
    y: h,
    bg: neon ? midnight : arcade ? "#ac2f3b" : color,
    ink: neon ? cyan : ivory,
  }
}

function sidewalk(b: Batch, area: Neighbourhood, avenue: number, side: number) {
  const { id, z } = area
  for (const edge of [4.35, 5.76]) b.box(avenue, 0.006, z + side * edge, 60, 0.014, 0.2, ivory)
  const center = z + side * 7.98
  b.box(avenue, 0.013, center, 60, 0.032, 4, id === "ai" ? "#393556" : id === "opensource" ? "#dbb790" : "#e7e5dc")
  if (id === "games") {
    for (let i = 0; i < 100; i++)
      b.box(avenue + (i - 49.5) * 0.6, 0.033, z + side * 6.32, 0.6, 0.018, 0.59, i % 2 ? ivory : iron)
  }
  if (id === "opensource") {
    for (let i = -23; i <= 23; i++) b.box(avenue + i * 1.27, 0.035, center, 0.044, 0.02, 3.98, timber)
  }
  if (id === "ai") {
    b.shape("glow", avenue, 0.035, z + side * 6.14, 60, 0.045, 0.22, side > 0 ? pink : cyan)
    b.shape("glow", avenue, 0.038, z + side * 6.49, 60, 0.045, 0.072, side > 0 ? pink : cyan)
  }
}

function streetlamp(b: Batch, area: Neighbourhood, x: number, z: number, side: number) {
  b.column(x, 2.82, z, 0.23, 5.64, iron)
  b.column(x, 0.51, z, 0.45, 1.02, iron)
  b.shape("glow", x, 5.51, z, 0.57, 0.55, 0.57, area.id === "ai" ? cyan : "#fff3aa")
  b.box(x, 5.93, z, 0.86, 0.3, 0.86, iron)
  if (area.id === "ai") {
    const strip = side > 0 ? pink : cyan
    b.shape("glow", x, 2.87, z, 0.26, 3.63, 0.26, strip)
    b.shape("glow", x, 6.13, area.z + 3.605 * side, 0.22, 0.12, 7.21, strip)
  }
  if (area.id === "games") {
    b.box(x, 4.87, z, 0.96, 1.44, 0.86, iron)
    for (let k = 0; k < 3; k++) {
      b.shape("glow", x, 4.4 + k * 0.47, z, 1.01, 0.27, 0.28, ["#6fff9a", gold, "#ff5962"][k])
    }
  }
  if (area.id === "opensource" && side === 1) {
    const height = (i: number) => 4.25 + (i * i) / 49
    for (let i = -7; i <= 7; i++) {
      b.beam([x, height(i - 0.5), area.z + i - 0.5], [x, height(i + 0.5), area.z + i + 0.5], 0.06, 0.09, timber)
      b.shape(
        "cone",
        x,
        height(i) - 0.38,
        area.z + i,
        0.11,
        0.78,
        0.76,
        swatches[(i + 7) % swatches.length],
        0,
        Math.PI,
      )
    }
  }
}

function crossing(b: Batch, area: Neighbourhood) {
  for (let i = 0; i < 4; i++) {
    b.place(area.x, 0, area.z, (i * Math.PI) / 2)
    b.box(0, 0.003, 7.78, 12, 0.008, 3.5, "#808f95")
    for (let j = -5; j <= 5; j++) b.box(j, 0.011, 7.65, 0.66, 0.011, 2.1, ivory)
    b.box(3.1, 0.011, 9.29, 5.23, 0.011, 0.22, ivory)
  }
  b.place(0, 0, 0, 0)
}

export function buildAvenue(area: Neighbourhood, b: Batch, obstacles: Obstacle[]) {
  if (area.id === "creative") return [gateway(b, area, 1, obstacles)]
  const { id, x, z } = area
  if (id !== "opensource") crossing(b, area)
  corners(b, area, obstacles)
  for (const half of [-1, 1]) {
    const avenue = x + half * 44
    for (const side of [-1, 1]) {
      sidewalk(b, area, avenue, side)
      for (let j = 0; j < 5; j++) {
        const px = x + half * (26 + 12 * j)
        const pz = z + side * 7.21
        if (id === "saas" && j % 2 === 0) {
          planter(b, px, pz, false)
          palm(b, px, pz, 6.15 + j * 0.33)
          obstacles.push({ x: px, z: pz, w: 2.34, d: 1.87 })
          continue
        }
        obstacles.push({ x: px, z: pz, w: 0.46, d: 0.46 })
        streetlamp(b, area, px, pz, side)
      }
    }
  }
  return [-1, 1].map((dir) => gateway(b, area, dir, obstacles))
}

export function avenues(root: Group, shapes: Shapes, obstacles: Obstacle[]) {
  const signs = new Wayfinding(neighbourhoods.length * 4)
  const stages = neighbourhoods.map((area) => {
    const street = new Group()
    const b = new Batch()
    street.name = area.name
    for (const gate of buildAvenue(area, b, obstacles)) {
      for (const yaw of [gate.angle, gate.angle + Math.PI]) {
        const x = gate.x + 0.49 * Math.sin(yaw)
        const z = gate.z + 0.49 * Math.cos(yaw)
        signs.board(b, x, gate.y, z, yaw, gate.width, gate.height, area.name, gate.bg, gate.ink)
      }
    }
    b.finish(shapes, street)
    root.add(street)
    return { street, area }
  })
  const labels = signs.finish()
  root.add(labels.mesh)
  return {
    update(position: Vector3, radius: number) {
      for (const { street, area } of stages) {
        street.visible = Math.abs(position.x - area.x) < radius + 82 && Math.abs(position.z - area.z) < radius + 22
      }
    },
    dispose() {
      labels.dispose()
    },
  }
}
