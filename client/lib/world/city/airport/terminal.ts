import { Group } from "three"
import type { Obstacle } from "../../types"
import type { Ground } from "../ground"
import { bench, palm, planter } from "../promenade"
import { Batch, type Shapes } from "../shapes"
import type { Wayfinding } from "./signs"

const frame = "#24425a"
const sky = "#599cba"
const glass = "#397590"
const ice = "#8dcede"
const white = "#fff2d8"
const coral = "#f2714a"
const teal = "#15837e"
const gold = "#ffc550"
const tau = Math.PI * 2

function hall(b: Batch, signs: Wayfinding) {
  b.box(136, 3.61, 6.5, 29.94, 7.2, 14.94, "#2f637d")
  b.box(136, 0.23, 6.5, 30.15, 0.46, 15.09, frame)
  b.box(136, 4.21, 6.5, 30.4, 0.42, 15.4, white)
  b.box(136, 4.55, 6.5, 30.36, 0.2, 15.37, frame)
  b.box(136, 7.23, 6.5, 30.35, 0.43, 15.54, frame)
  for (const side of [-1, 1]) {
    const x = 136 + 15 * side
    for (let i = 0; i < 6; i++) {
      const z = 0.25 + 2.5 * i
      b.box(x, 2.25, z, 0.1, 3.48, 2.43, i % 2 ? glass : sky)
      b.box(x, 5.83, z, 0.12, 2.31, 2.42, i % 2 ? ice : sky)
      b.box(x, 3.8, z - 1.25, 0.27, 7.6, 0.12, frame)
    }
    b.box(x, 7.55, 6.5, 0.24, 4.15, 15, sky)
    for (let k = 0; k < 24; k++) b.box(x + side * 0.22, 8.2, -0.81 + k * 0.63, 0.2, 2.92, 0.27, white)
    const z = 6.5 + 7.5 * side
    for (let i = -7; i <= 7; i++) {
      const cx = 136 + 2 * i
      const h = Math.abs(i) * 0.32
      b.box(cx, 2.19, z, 1.95, 3.54, 0.12, i % 2 ? glass : sky)
      b.box(cx, 5.96 + h / 2, z, 1.95, 2.61 + h, 0.16, i % 3 ? sky : ice)
      b.box(cx - 0.99, 3.79 + h / 2, z + 0.11 * side, 0.096, 7.55 + h, 0.13, frame)
      b.box(cx, 3.41, z + side * 0.079, 1.94, 0.96, 0.08, "#26546f")
      if (i % 3 === 1 || i % 3 === -1) b.box(cx - 0.17, 2.17, z + 0.083 * side, 0.19, 2.91, 0.03, "#82c2d6", 0, -0.46)
    }
    const slope = 0.16 * side
    const center = 136 + side * 8.37
    b.box(center, 8.88, 7.51, 17, 0.71, 20, white, 0, slope)
    b.box(center, 8.49, 7.51, 16.96, 0.19, 19.87, frame, 0, slope)
    b.box(center, 8.9, 17.57, 16.9, 0.28, 0.18, teal, 0, slope)
    for (let i = 0; i < 6; i++) {
      b.box(center, 9.29, -1.61 + 3.5 * i, 16.89, 0.13, 0.18, "#d5c3ab", 0, slope)
      b.box(center, 9.36, 0.1 + 3.43 * i, 9.54, 0.13, 2.65, "#4489a0", 0, slope)
      b.box(center, 9.42, 0.1 + 3.43 * i, 9.57, 0.092, 0.074, ice, 0, slope)
    }
    for (const dx of [10.5, 14.66]) {
      const base = 136 + side * dx
      b.box(base, 4.5, 14.38, 0.36, 9, 0.67, white)
      b.beam([base, 4.12, 14.41], [base - side * 3.02, 6.67 + dx * 0.16, 16.87], 0.29, 0.36, white)
    }
    const entrance = 136 + side * 6
    b.box(entrance, 1.67, 14.51, 5.21, 3.34, 0.89, frame)
    for (const s of [-1, 1]) {
      b.box(entrance + 1.19 * s, 1.38, 15, 2.29, 2.74, 0.12, "#4486a4")
      b.box(entrance + 1.28 * s, 1.11, 15.07, 2.14, 0.17, 0.06, white)
      b.box(entrance + 0.2 * s, 1.22, 15.09, 0.061, 0.58, 0.083, frame)
    }
    signs.board(b, entrance, 3.19, 19.24, 0, 5.25, 0.83, side > 0 ? "Departures" : "Arrivals",
      side > 0 ? "#efa83e" : teal, side > 0 ? frame : white, true)
    for (let i = 0; i < 7; i++) {
      b.box(136 + side * (0.41 + 0.41 * i), 2.04, 14.34, 0.19, 4.08, 0.42, "#c88b55")
    }
  }
  b.box(136, 3.87, 16.65, 21.45, 0.41, 5.54, white)
  b.box(136, 3.63, 16.66, 21.42, 0.12, 5.47, teal)
  for (let i = 0; i < 9; i++) b.shape("glow", 126.71 + i * 2.33, 3.55, 19.19, 1.52, 0.09, 0.16, "#ffe9a7")
  for (const x of [126, 132.92, 139.08, 146]) {
    b.column(x, 1.79, 18.57, 0.25, 3.58, frame)
    b.column(x, 0.32, 18.57, 0.44, 0.66, "#d0bc9f")
    for (const side of [-1, 1]) b.beam([x, 2.65, 18.57], [x + side, 3.6, 18.57], 0.14, 0.14, frame)
  }
  signs.board(b, 136, 2.27, 14.86, 0, 4.51, 0.72, "Helipad   →", teal)
  signs.board(b, 136, 1.47, 14.86, 0, 4.51, 0.72, "Runway   →", "#efa83e", frame)
  signs.board(b, 136, 5.96, 14.62, 0, 15.4, 1.84, "Marcel International", "#104353", white, true)
  signs.board(b, 136, 5.85, -1.46, Math.PI, 11.81, 1.72, "Marcel Air", "#104353", white, true)
  b.box(136, 4.97, 14.62, 15.56, 0.16, 0.26, coral)
  b.shape("glow", 136, 6.98, 14.62, 15.56, 0.097, 0.32, "#ffdf9a")
}

function forecourt(b: Batch, ground: Ground, obstacles: Obstacle[]) {
  for (const side of [-1, 1]) {
    const x = 136 + side * 13.18
    planter(b, x, 21.38, true)
    palm(b, x, 21.38, 6.11)
    ground.cast(x, 21.38, 4.58, 1.78, 0.68)
    ground.cast(x, 21.38, 0.52, 0.5, 6.1)
    ground.shade(x + 3.36, 18.01, 2.25, 2.05)
    obstacles.push({ x, z: 21.38, w: 4.58, d: 1.78 })
    for (let i = 0; i < 2; i++) {
      const bx = 136 + side * (4.39 + i * 2.35)
      b.place(bx, 0, 20.95, 0)
      bench(b)
      ground.cast(bx, 20.95, 2.04, 0.66, 1)
      obstacles.push({ x: bx, z: 20.95, w: 2.04, d: 0.66 })
    }
    b.place(0, 0, 0, 0)
    for (let i = 0; i < 5; i++) {
      const px = 136 + side * (3.4 + 2.41 * i)
      b.column(px, 0.41, 25.56, 0.23, 0.82, frame)
      b.shape("glow", px, 0.71, 25.56, 0.22, 0.068, 0.23, "#ffcf57")
      ground.cast(px, 25.56, 0.22, 0.22, 0.8)
      obstacles.push({ x: px, z: 25.56, w: 0.22, d: 0.22 })
    }
  }
}

function controlTower(b: Batch) {
  b.place(155.4, 0, 5, 0)
  b.column(0, 0.39, 0, 6.99, 0.78, frame)
  b.shape("taper", 0, 7.39, 0, 5.62, 13.9, 5.62, white)
  for (let i = 0; i < 8; i++) {
    const a = i * tau / 8 + tau / 16
    const x = Math.sin(a), z = Math.cos(a)
    b.beam([2.52 * x, 0.72, 2.52 * z], [1.61 * x, 13.86, 1.61 * z], 0.26, 0.31, teal)
  }
  b.column(0, 12.61, 0, 4.61, 0.61, coral)
  b.shape("taper", 0, 14, 0, 7.2, 2.4, 7.2, white, 0, Math.PI)
  b.column(0, 15.14, 0, 8.49, 0.47, frame)
  b.column(0, 15.52, 0, 8.74, 0.34, coral)
  b.column(0, 17.24, 0, 7.26, 3.11, "#347896")
  for (let i = 0; i < 10; i++) {
    const a = i * tau / 10
    const x = Math.sin(a), z = Math.cos(a)
    b.box(3.64 * x, 17.29, 3.64 * z, 0.13, 3.39, 0.15, frame, a)
    b.box(4.24 * x, 16, 4.24 * z, 0.076, 0.91, 0.088, frame, a)
    const p = a + tau / 20
    b.box(4.03 * Math.sin(p), 16.44, 4.03 * Math.cos(p), 2.67, 0.093, 0.084, frame, p)
    b.shape("glow", 3.48 * Math.sin(p), 16.17, 3.48 * Math.cos(p), 1.96, 0.23, 0.081, "#ffdb90", p)
  }
  b.column(0, 18.82, 0, 8.27, 0.41, white)
  b.column(0, 19.16, 0, 6.12, 0.34, frame)
  b.column(0, 20.04, 0, 1.09, 1.61, white)
  b.column(0, 22.19, 0, 0.15, 3.23, frame)
  b.shape("glow", 0, 23.71, 0, 0.34, 0.31, 0.34, "#ff3c37")
  b.place(0, 0, 0, 0)
}

export function terminal(parent: Group, shapes: Shapes, signs: Wayfinding, ground: Ground, obstacles: Obstacle[]) {
  const b = new Batch()
  hall(b, signs)
  ground.cast(136, 6.5, 30, 15, 9)
  ground.cast(137.97, 14.53, 21.6, 5.6, 0.14)
  obstacles.push({ x: 136, z: 6.5, w: 30.4, d: 15.61 }, { x: 136, z: 14.64, w: 17.23, d: 1.18 })
  for (const x of [126, 132.92, 139.08, 146]) {
    obstacles.push({ x, z: 18.57, w: 0.36, d: 0.36 })
    ground.cast(x, 18.57, 0.23, 0.23, 3.6)
  }
  forecourt(b, ground, obstacles)
  controlTower(b)
  ground.cast(155.4, 5, 4.55, 4.55, 17.6)
  ground.shade(165, -4.6, 4.1, 4.1)
  ground.shade(155.4, 5, 3.73, 3.73)
  obstacles.push({ x: 155.4, z: 5, w: 6.55, d: 6.55 })
  b.finish(shapes, parent)
  const radar = new Group()
  radar.position.set(155.4, 20.99, 5)
  b.box(0, 0, 0, 4.96, 1.29, 0.5, frame)
  for (let i = -2; i <= 2; i++) b.box(i, 0, 0, 0.82, 1.1, 0.56, i % 2 ? white : coral)
  b.box(0, -0.68, 0, 5.32, 0.13, 0.67, gold)
  b.finish(shapes, radar)
  parent.add(radar)
  return radar
}
