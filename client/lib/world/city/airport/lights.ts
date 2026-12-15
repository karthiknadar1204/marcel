import { Group } from "three"
import type { Obstacle } from "../../types"
import type { Ground } from "../ground"
import { palm } from "../promenade"
import { Batch, type Shapes } from "../shapes"
import type { Wayfinding } from "./signs"

const tau = Math.PI * 2
const metal = "#364b61"
const coral = "#fa5733"
const gold = "#ffd154"
const white = "#fff5e2"

function lights(b: Batch) {
  for (const side of [-1, 1]) {
    for (let z = -82; z <= 82; z += 4) {
      const x = 193 + side * 15.4
      if (side < 0 && [64, -16, -49, -73].some(d => Math.abs(z - d) < 6)) continue
      b.box(x, 0.099, z, 0.24, 0.21, 0.24, metal)
      b.shape("glow", x, 0.24, z, 0.29, 0.15, 0.29, Math.abs(z) > 60 ? gold : white)
    }
    for (let i = 0; i < 11; i++) {
      b.shape("glow", 180 + i * 2.6, 0.014, 83.6 * side, 0.85, 0.04, 0.24, side > 0 ? "#81ff9f" : "#ff522f")
    }
    for (let z = -77; z < 70; z += 6) {
      b.shape("glow", 165 + side * 5.31, 0.011, z, 0.29, 0.04, 0.49, "#6ed7ff")
    }
  }
  for (let i = 0; i < 24; i++) {
    const angle = tau * i / 24
    const x = 148 + Math.sin(angle) * 10.23, z = -49 + Math.cos(angle) * 10.23
    b.column(x, 0.052, z, 0.37, 0.12, metal)
    b.shape("glow", x, 0.128, z, 0.21, 0.062, 0.21, "#6bffba")
  }
}

function windsock(b: Batch, ground: Ground, obstacles: Obstacle[], x: number, z: number) {
  b.column(x, 0.22, z, 0.98, 0.45, metal)
  for (let i = 0; i < 8; i++) b.column(x, 0.68 + 0.89 * i, z, 0.18, 0.89, i % 2 ? white : coral)
  b.shape("glow", x, 7.55, z, 0.24, 0.23, 0.24, coral)
  ground.cast(x, z, 0.17, 0.17, 7.51)
  obstacles.push({ x, z, w: 0.53, d: 0.53 })
}

function directions(b: Batch, signs: Wayfinding, ground: Ground, obstacles: Obstacle[]) {
  const x = 173.9
  for (const z of [28.06, 33.94]) b.column(x, 1.91, z, 0.2, 3.82, metal)
  signs.board(b, x, 3.31, 31, -Math.PI / 2, 6.78, 1.24, "←  Helipad", "#176962")
  signs.board(b, x, 1.94, 31, -Math.PI / 2, 6.78, 1.24, "Runway  →", gold, metal)
  ground.cast(x, 31, 0.2, 6.81, 3.9)
  obstacles.push({ x, z: 31, w: 0.34, d: 6.81 })
  for (const [z, label] of [[-55.49, "H1  ←"], [70.58, "←  36"]] as const) {
    const facing = z < 0 ? 0 : Math.PI
    const px = z < 0 ? 157.06 : 174.31
    b.box(px, 0.47, z, 3.51, 0.94, 0.62, metal)
    signs.board(b, px, 0.6, z + Math.cos(facing) * 0.34, facing, 3.36, 0.93, label, gold, metal)
    obstacles.push({ x: px, z, w: 3.51, d: 0.75 })
    ground.cast(px, z, 3.51, 0.61, 0.95)
  }
}

function landscaping(b: Batch, ground: Ground, obstacles: Obstacle[]) {
  for (const [x, z] of [[119, -8], [119, -24], [119, -40], [119, -55], [217, -75], [217, -57], [217, -26], [217, 48], [217, 71]]) {
    const h = 6.1 + Math.sin(z)
    palm(b, x, z, h)
    ground.cast(x, z, 0.4, 0.37, h)
    ground.shade(x + 0.53 * h, z - 0.53 * h, 2.25, 2.06)
    obstacles.push({ x, z, w: 0.54, d: 0.54 })
  }
  for (const [x, z] of [[129, -30], [129, -59], [214, -35], [214, 37], [156, 22]]) {
    b.column(x, 0.36, z, 0.69, 0.72, gold)
    b.column(x, 4.78, z, 0.17, 9.56, metal)
    b.box(x, 9.46, z, 3.45, 0.31, 0.41, metal)
    for (const side of [-1, 1]) {
      b.box(x + 1.17 * side, 9.29, z, 1.12, 0.23, 1.32, metal)
      b.shape("glow", x + 1.17 * side, 9.16, z, 1.01, 0.083, 1.21, "#ffe3ac")
    }
    ground.cast(x, z, 0.19, 0.18, 9.55)
    ground.shade(x + 5, z - 5, 1.85, 0.67)
    obstacles.push({ x, z, w: 0.51, d: 0.51 })
  }
}

export function runwayLights(parent: Group, shapes: Shapes, signs: Wayfinding, ground: Ground, obstacles: Obstacle[]) {
  const b = new Batch()
  lights(b)
  directions(b, signs, ground, obstacles)
  windsock(b, ground, obstacles, 214, 15)
  windsock(b, ground, obstacles, 129, -41.5)
  landscaping(b, ground, obstacles)
  b.finish(shapes, parent)
  const wind = new Group()
  wind.position.set(214, 6.38, 15)
  const second = new Group()
  second.position.set(129, 6.38, -41.5)
  for (const flag of [wind, second]) {
    for (let i = 0; i < 6; i++) {
      const diameter = 1.37 - 0.14 * i
      b.shape("post", 0.54 + 0.73 * i, 0, 0, diameter, 0.731, diameter, i % 2 ? white : coral, 0, Math.PI / 2)
    }
    b.finish(shapes, flag)
    parent.add(flag)
  }
  return {
    update(time: number) {
      wind.rotation.y = -0.38 + 0.35 * Math.sin(time * 0.64)
      wind.rotation.z = -0.16 + 0.09 * Math.sin(time * 3.1)
      second.rotation.y = wind.rotation.y + 0.13
      second.rotation.z = wind.rotation.z + 0.038
    },
  }
}
