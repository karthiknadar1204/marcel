import type { Group } from "three"
import type { Obstacle } from "../../types"
import { Batch, type Shapes } from "../shapes"
import type { Wayfinding } from "./signs"

const steel = "#354958"
const coral = "#ea6a49"
const cream = "#fff6dc"

export function bridge(parent: Group, shapes: Shapes, signs: Wayfinding, obstacles: Obstacle[]) {
  const b = new Batch()
  b.box(92, -0.34, 31, 44, 0.68, 10, "#657381")
  for (let x = 72; x <= 112; x += 4.3) b.box(x, 0.012, 31, 2.25, 0.024, 0.16, "#f9d686")
  for (const side of [-1, 1]) {
    const z = 31 + side * 4.84
    b.box(92, 0.009, 31 + side * 3.53, 44, 0.018, 0.86, "#759fa0")
    b.box(92, 0.015, 31 + side * 3.1, 44, 0.03, 0.13, cream)
    b.box(92, 0.048, 31 + side * 4.46, 44, 0.099, 1.02, "#e5d7bd")
    b.box(92, 0.17, z, 44, 0.35, 0.37, steel)
    b.box(92, 0.91, z, 44, 0.12, 0.18, coral)
    b.box(92, 0.58, z, 44, 0.059, 0.074, cream)
    obstacles.push({ x: 92, z, w: 44, d: 0.58 })
    for (let i = 0; i <= 32; i++) {
      const x = 70 + i * 44 / 32
      b.box(x, 0.62, z, 0.1, 0.64, 0.096, steel)
      if (i % 4 === 0) b.shape("glow", x, 1.04, z, 0.22, 0.15, 0.21, "#ffda84")
    }
    for (const x of [80, 104]) {
      b.box(x, 0.11, z, 1.44, 1.74, 1.34, steel)
      b.box(x, 5.91, z, 0.83, 11.88, 0.82, coral)
      b.box(x, 5.65, z + side * 0.44, 0.42, 10.51, 0.13, "#b94b3b")
      b.box(x, 11.91, z, 0.94, 0.23, 0.94, cream)
      b.shape("glow", x, 12.14, z, 0.28, 0.28, 0.29, "#f84436")
      b.beam([x, 5.66, z], [x, 7.73, z - side * 2.58], 0.36, 0.3, coral)
      obstacles.push({ x, z, w: 1.44, d: 1.34 })
      for (const dir of [-1, 1]) {
        for (let i = 1; i <= 4; i++) {
          b.beam([x, 8 + i * 0.87, z], [x + dir * 2.44 * i, 0.25, z], 0.091, 0.091, cream)
        }
      }
    }
  }
  for (const x of [80, 104]) {
    b.box(x, 7.72, 31, 0.62, 0.72, 9.41, coral)
    b.box(x, 7.28, 31, 0.53, 0.19, 9.37, cream)
    for (const z of [28.94, 33.06]) b.box(x, 6.68, z, 0.108, 1.12, 0.12, steel)
    b.shape("glow", x, 5.15, 31, 0.27, 0.087, 4.06, "#ffebac")
  }
  signs.board(b, 80, 6.13, 31, -Math.PI / 2, 6.81, 1.78, "Airport ↑", "#176962", cream, true)
  signs.board(b, 104, 6.13, 31, Math.PI / 2, 6.81, 1.78, "Port Marcel ↑", "#176962")
  b.finish(shapes, parent)
}
