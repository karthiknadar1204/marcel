import { bench, planter } from "../promenade"
import { randomSequence } from "../shapes"
import { type Site, cream, iron, glass, honey, coral, teal } from "./site"

const cladding = ["#e2c8ab", "#7498a8", "#c9876a", "#aac4c9", "#67879b", "#fff1da"]
const windows = ["#315877", "#4e8daa", "#294c6a", "#619fb0", "#346783", "#568993"]
const paint = [teal, "#b74442", "#5c609d", coral, "#b57436", "#207294"]

function highrise(site: Site, x: number, z: number, floors: number, model: number, dir: number) {
  const { b } = site
  const w = model % 2 ? 15.4 : 17.66, d = model % 3 ? 16.72 : 14.6
  const height = 4.52 + floors * 2.7
  const hue = cladding[model]
  const pane = windows[model]
  b.place(x, 0, z, dir > 0 ? 0 : Math.PI)
  b.box(0, 2.19, 0, w + 0.61, 4.4, d + 0.61, iron)
  b.box(0, height / 2 + 2, 0, w, height - 4, d, hue)
  for (let k = 0; k < floors; k++) {
    const y = 5.74 + k * 2.7
    b.box(0, y, 0, w + 0.074, model % 2 ? 2.2 : 1.66, d + 0.074, k % 4 ? pane : glass)
    if (k % 3 === 0) {
      b.shape("glow", 0.3 * w, y, 0, 1.64, 1.36, d + 0.12, "#ffde9b")
      b.box(0, y + 0.55, -0.22 * d, w + 0.14, 0.38, 1.57, "#a6d8e0")
    }
  }
  for (let i = -3; i <= 3; i++) {
    const a = i / 6.21
    const thickness = Math.abs(i) === 3 ? 0.67 : model % 2 ? 0.11 : 0.28
    b.box(a * w, height / 2 + 1.97, 0, thickness, height - 3.62, d + 0.22, hue)
    b.box(0, height / 2 + 1.97, a * d, w + 0.23, height - 3.62, thickness, hue)
    b.box(a * w * 0.86, 1.69, 0, 0.125 * w, 2.93, d + 0.69, i ? "#5093a6" : "#25435a")
    b.box(0, 1.76, a * d * 0.84, w + 0.67, 2.73, 0.116 * d, i % 2 ? glass : "#427692")
  }
  const accent = paint[model]
  b.box(0, 3.61, 0, w + 0.78, 0.71, d + 0.8, accent)
  b.box(0, 4.09, 0, w + 1.26, 0.23, d + 1.26, cream)
  b.box(0, 3.4, d / 2 + 1.26, 4.61, 0.27, 2.62, accent)
  b.shape("glow", 0, 3.24, d / 2 + 2.42, 4.16, 0.11, 0.16, "#ffdfb0")
  b.box(0, height + 0.16, 0, w + 0.53, 0.34, d + 0.53, cream)
  b.box(0.66, height + 1.47, -0.95, w * 0.57, 2.35, d * 0.57, hue)
  for (let i = 0; i < 4; i++) b.box(1.11, height + 0.76 + 0.45 * i, -0.95, w * 0.52, 0.22, d * 0.59, iron)
  if (model % 2) {
    b.box(-2.82, height + 4.3, 0, 0.19, 5.82, 0.19, iron)
    b.shape("glow", -2.82, height + 7.18, 0, 0.39, 0.43, 0.39, "#ff6344")
  }
  b.place(0, 0, 0, 0)
  site.block(x, z, w + 0.65, d + 0.65, height)
}

function clockTower(site: Site) {
  const { b } = site
  b.place(-311, 0, -56, 0)
  b.box(0, 14.4, 0, 16, 28.8, 16, "#b56e5d")
  for (let i = -2; i <= 2; i++) {
    b.box(i * 3, 14.4, 0, 0.54, 29, 16.37, cream)
    b.box(0, 14.4, i * 3, 16.37, 29, 0.54, cream)
  }
  for (let i = 0; i < 7; i++) b.box(0, i * 3.86 + 2.2, 0, 16.14, 2.43, 16.14, iron)
  b.box(0, 28.1, 0, 17.42, 0.98, 17.42, cream)
  b.box(0, 32, 0, 11.55, 8, 11.55, "#aa6550")
  for (const side of [-1, 1]) {
    b.shape("post", 0, 32, 5.91 * side, 6.1, 0.38, 6.1, cream, 0, 0, Math.PI / 2)
    b.shape("post", 5.91 * side, 32, 0, 6.1, 0.38, 6.1, cream, 0, Math.PI / 2)
    for (const angle of [0.22, -1.08]) {
      const a = Math.sin(angle), y = 32 + Math.cos(angle)
      b.box(-a, y, 6.21 * side, 0.23, 2.42, 0.22, iron, 0, angle)
      b.box(6.21 * side, y, a, 0.22, 2.42, 0.23, iron, 0, 0, angle)
    }
  }
  b.box(0, 36.05, 0, 12.23, 0.6, 12.23, cream)
  b.shape("cone", 0, 39.56, 0, 12, 7.2, 12, teal)
  b.column(0, 43.06, 0, 0.21, 3.26, honey)
  b.shape("glow", 0, 44.76, 0, 0.42, 0.4, 0.42, "#ffd284")
  b.place(0, 0, 0, 0)
  site.block(-311, -56, 16.4, 16.4, 35)
}

function pocketPark(site: Site, x: number, z: number) {
  const { b } = site
  b.box(x, 0.018, z, 22, 0.052, 21.31, "#8cb97a")
  for (const s of [-1, 1]) {
    site.palm(x + 7.81 * s, z - 6, 6.8)
    planter(b, x + s * 7.81, z - 6, true)
    site.block(x + s * 7.81, z - 6, 4.6, 1.84, 0.9)
    b.place(x + 5 * s, 0, z + 7, Math.PI)
    bench(b)
    b.place(0, 0, 0, 0)
    site.block(x + 5 * s, z + 7, 2.11, 0.66, 1.21)
  }
  b.column(x, 0.28, z, 6.6, 0.56, cream)
  b.column(x, 0.58, z, 5.44, 0.31, iron)
  for (let i = 0; i < 7; i++) b.box(x, 1.19 + i * 0.83, z, 4.22 - i * 0.24, 0.86, 1.35, i % 2 ? honey : coral, i * 0.59)
  site.block(x, z, 5.6, 5.6, 6.38)
}

export function skyline(site: Site) {
  const { b, signs } = site
  const rand = randomSequence(932)
  const xs = [-441, -397, -366, -311, -275, -213]
  const zs = [-139, -85, -56, -8, 15, 56, 77, 123]
  for (const x of xs) {
    for (const z of zs) {
      if (x === -311 && z === -56) continue
      if ((z === -8 || z === 56) && (x === -366 || x === -275)) {
        pocketPark(site, x, z)
        continue
      }
      const central = Math.abs(x + 336) < 50 && Math.abs(z) < 90
      const floors = central ? 6 + Math.floor(rand() * 7) : 2 + Math.floor(rand() * 7)
      highrise(site, x, z, floors, Math.floor(rand() * 6), z < -31 ? 1 : -1)
    }
  }
  clockTower(site)
  signs.board(b, -311, 9.31, -47.4, 0, 12.7, 1.96, "Grand Central", iron, cream)
  signs.board(b, -319.56, 7.1, -56, -Math.PI / 2, 11.7, 1.86, "Grand Central", iron, cream)
  for (const x of [-422, -336, -244]) {
    for (const s of [-1, 1]) {
      for (let z = -147; z < 145; z += 17) {
        const dx = x + s * 7.62
        if ([-112, -31, 36, 96].some(crossing => Math.abs(crossing - z) < 10)) continue
        if (z % 2) site.streetlight(dx, z, -s)
        else site.palm(dx, z, 5.76)
      }
    }
  }
  for (const z of [-96, -66, -6, 65]) {
    for (const side of [-1, 1]) {
      const x = -336 + 7.3 * side
      b.box(x, 2.81, z, 0.11, 5.62, 0.11, iron)
      b.box(x, 4.23, z, 1.07, 2.77, 0.08, side > 0 ? coral : teal)
      b.box(x, 4.82, z, 1.09, 0.16, 0.12, cream)
      site.block(x, z, 0.17, 0.17, 5.66)
    }
  }
}
