import type { Neighbourhood } from "../layout"
import type { Obstacle } from "../types"
import { planter, tree } from "./promenade"
import type { Batch } from "./shapes"

const brass = "#e4ab61"
const cream = "#fff0cd"
const blue = "#17385c"
const red = "#ef554a"

function orbit(b: Batch, height: number, radius: number, tilt: number, color: string) {
  const arc = (i: number): [number, number, number] => {
    const angle = i * Math.PI / 12
    const x = Math.sin(angle) * radius
    return [x * Math.cos(tilt), height + x * Math.sin(tilt), radius * Math.cos(angle)]
  }
  for (let i = 0; i < 24; i++) b.beam(arc(i), arc(i + 1), 0.12, 0.12, color)
  b.shape("rock", ...arc(4), 0.51, 0.51, 0.51, color)
}

export function discoveryPavilion(b: Batch) {
  b.column(0, 4.93, 0, 7.52, 0.53, blue)
  b.column(0, 5.28, 0, 6.89, 0.23, brass)
  b.column(0, 5.6, 0, 4.92, 0.49, cream)
  b.shape("rock", 0, 7.72, 0, 5.08, 5.08, 5.08, "#238da4")
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6
    const y = Math.sin(i * 2.55)
    const r = 2.19 - y * y * 0.19
    b.shape("leaf", Math.sin(a) * r, 7.72 + y, Math.cos(a) * r, 1.79, 1.68, 0.79,
      i % 3 ? "#7ac28d" : "#b9dc85", a, i)
  }
  orbit(b, 7.72, 3.37, 0.41, brass)
  orbit(b, 7.72, 3.89, -0.64, cream)
  for (const side of [-1, 1]) {
    planter(b, side * 3, 3.48, false)
    b.box(side * 4.7, 2.2, 4.9, 0.48, 4.4, 0.25, blue)
    b.shape("glow", side * 4.7, 2.2, 5.05, 0.08, 4.33, 0.09, "#ffdb99")
    for (let i = 0; i < 8; i++) {
      b.box(side * 4.84, 2.2, i - 3.9, 0.19, 4.41, 0.24, brass, side * 0.42)
    }
  }
  return 10.4
}

function exchange(b: Batch) {
  const glass = "#287287"
  for (let i = 0; i < 3; i++) {
    const y = 0.4 + i * 3.52
    const w = 4.89 - i * 1.04
    b.box(0, y + 1.76, 0, w, 3.52, w, glass)
    b.box(0, y + 3.38, 0, w + 0.31, 0.34, w + 0.31, blue)
    b.shape("glow", 0, y + 3.53, 0, w + 0.32, 0.07, w + 0.32, "#ffda98")
    for (let j = -2; j <= 2; j++) {
      b.box(j * w * 0.23, y + 1.58, 0, 0.12, 3.17, w + 0.18, brass)
      b.box(0, y + 1.58, j * w * 0.23, w + 0.18, 3.17, 0.12, brass)
    }
  }
  b.shape("cone", 0, 12.32, 0, 2.83, 2.85, 2.83, brass)
  b.column(0, 13.99, 0, 0.13, 2.11, blue)
  b.shape("glow", 0, 15.13, 0, 0.26, 0.26, 0.26, red)
  return 15.3
}

function relay(b: Batch) {
  const mint = "#56f8ef"
  const pink = "#ff70bb"
  const violet = "#3a276f"
  for (let i = 0; i < 6; i++) {
    const w = 4.12 - i * 0.35
    const y = 0.76 + i * 0.77
    b.box(0, y, 0, w, 0.75, w, violet, i * 0.21)
    b.shape("glow", 0, y + 0.39, 0, w, 0.085, w, i % 2 ? mint : pink, i * 0.21)
  }
  b.shape("cone", 0, 6.1, 0, 2.9, 2.3, 2.9, "#6955bb", 0, Math.PI)
  b.shape("cone", 0, 8.4, 0, 2.9, 2.3, 2.9, "#d19aff")
  orbit(b, 7.25, 2.95, 0.89, mint)
  orbit(b, 7.25, 2.7, -0.83, pink)
  return 9.8
}

function joystick(b: Batch) {
  const plum = "#342f57"
  for (let i = 0; i < 5; i++) {
    const w = 5.18 - i * 0.31
    b.box(0, 0.8 + i * 0.76, 0, w, 0.77, w, i % 2 ? "#6f57ad" : plum)
  }
  b.box(0, 4.23, 0, 5.44, 0.28, 4.52, "#ffbf3c")
  for (let i = -3; i <= 3; i++) b.shape("glow", i * 0.69, 4.24, 0, 0.41, 0.14, 4.59, cream)
  for (let i = 0; i < 3; i++) b.column(-0.97, 4.52 + i * 0.26, 0, 2.19 - 0.42 * i, 0.27, plum)
  b.column(-0.97, 6.11, 0, 0.49, 2.36, "#b1cadf")
  b.shape("rock", -0.97, 7.7, 0, 3.09, 3.09, 3.09, red)
  b.shape("rock", -1.48, 8.54, 0.94, 0.72, 0.33, 0.49, "#ffc3a5")
  for (const side of [-1, 1]) {
    b.column(1.34, 4.52, side * 0.94, 1.53, 0.32, plum)
    b.column(1.34, 4.79, side * 0.94, 1.31, 0.29, side < 0 ? red : "#7beec2")
  }
  return 9.3
}

function lighthouse(b: Batch) {
  for (let i = 0; i < 4; i++) b.column(0, 1.45 + i * 2.1, 0, 4.65 - i * 0.46, 2.1, i % 2 ? cream : red)
  b.column(0, 8.8, 0, 4.43, 0.36, blue)
  b.column(0, 9.97, 0, 2.35, 2.11, "#ffd379")
  b.shape("glow", 0, 9.98, 0, 1.95, 1.81, 1.95, "#fff6af", Math.PI / 4)
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4
    b.column(Math.sin(a) * 1.31, 9.97, Math.cos(a) * 1.31, 0.15, 2.16, blue)
  }
  b.shape("cone", 0, 11.97, 0, 4.1, 2.18, 4.1, blue)
  b.column(0, 13.15, 0, 0.12, 2.48, blue)
  b.box(0.77, 13.91, 0, 1.51, 0.71, 0.08, red)
  return 14.4
}

const monuments = { saas: exchange, ai: relay, games: joystick, opensource: lighthouse }

export function corners(b: Batch, area: Neighbourhood, obstacles: Obstacle[]) {
  if (area.id === "creative") return
  for (const side of [-1, 1]) {
    for (const half of [-1, 1]) {
      const x = area.x + half * 11.18
      const z = area.z + side * 13.73
      b.place(x, 0, z, 0)
      if (half === -1 && side === -1) {
        b.column(0, 0.22, 0, 5.59, 0.44, cream)
        const height = monuments[area.id](b)
        obstacles.push({ x, z, w: 5.6, d: 5.6, height })
      } else {
        b.column(0, 0.25, 0, 3, 0.5, cream)
        b.column(0, 0.48, 0, 2.69, 0.19, "#568063")
        tree(b, 5 + half * 0.45, area.id === "ai" || area.id === "games")
        obstacles.push({ x, z, w: 2.96, d: 2.96, height: 6.3 })
      }
    }
  }
  b.place(0, 0, 0, 0)
}
