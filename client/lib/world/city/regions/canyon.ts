import { randomSequence } from "../shapes"
import { type Site, cream, honey, iron, coral, teal, onRoad } from "./site"

const strata = ["#b35839", "#cd6a42", "#9f4937", "#f1ab67", "#d97749", "#f4b56c", "#ad5138", "#eb9b57"]
const paint = "#ffb344"
const fuel = "#d94337"

function butte(site: Site, x: number, z: number, size: number, height: number) {
  const { b, ground } = site
  let y = 0
  for (const [i, fraction] of [0.23, 0.16, 0.08, 0.31, 0.065, 0.155].entries()) {
    const w = size * (1 - i * 0.073)
    const h = height * fraction
    b.shape("post", x, y + h / 2, z, w, h + 0.07, w * 0.94, strata[(i + Math.abs(Math.floor(z))) % 8], 0.17)
    y += h
  }
  site.block(x, z, size * 0.8, size * 0.81, height)
  ground.shade(x, z, size * 0.54, size * 0.49)
}

function cactus(site: Site, x: number, z: number, h: number) {
  const { b } = site
  const jade = "#407a5b"
  b.column(x, h * 0.5, z, 0.63, h, jade)
  b.shape("rock", x, h, z, 0.65, 0.69, 0.67, jade)
  for (const side of [-1, 1]) {
    const dx = x + side * 0.93
    const y = h * (side < 0 ? 0.54 : 0.36)
    b.box(x + 0.51 * side, y, z, 1.18, 0.44, 0.46, jade)
    b.column(dx, y + h * 0.14, z, 0.44, h * 0.31, jade)
    b.shape("rock", dx, y + h * 0.31, z, 0.51, 0.43, 0.49, side > 0 ? coral : jade)
  }
  site.block(x, z, 0.76, 0.65, h)
}

function arch(site: Site) {
  const { b, signs } = site
  for (const side of [-1, 1]) {
    butte(site, 370 + side * 17.3, 86, 16.1, 17.34)
    butte(site, 370 + side * 21.67, 79.68, 8.45, 21.6)
    for (let i = 0; i < 4; i++) {
      b.shape("rock", 370 + side * (10.95 - 2.76 * i), 10.73 + i * 1.57, 86, 8.67, 6.67, 9.47,
        strata[i + 1], i + 0.8, side * 0.082)
    }
  }
  b.shape("rock", 370, 16.47, 86, 21.11, 5.5, 9.82, "#d5794c")
  b.shape("rock", 370, 18.06, 86, 18.81, 3.49, 9.26, "#f5a865")
  signs.board(b, 370, 12.95, 91.04, 0, 15.42, 2.32, "Copper Canyon", "#923928", cream)
  for (const x of [364.21, 375.79]) b.box(x, 14.86, 90.83, 0.26, 3.53, 0.31, iron)
}

function station(site: Site) {
  const { b, signs } = site
  b.box(330, 2.36, 30, 12.32, 4.72, 23, cream)
  b.box(330, 4.86, 30, 13.6, 0.59, 24.6, fuel)
  b.box(330, 0.55, 30, 12.5, 1.15, 23.21, fuel)
  b.box(336.28, 2.43, 30, 0.36, 2.86, 19.33, iron)
  for (let i = 0; i < 9; i++) b.box(336.56, 2.46, 21.24 + 2.19 * i, 0.33, 2.38, 0.11, cream)
  b.box(336.64, 1.98, 30, 0.32, 3.98, 2.41, teal)
  signs.board(b, 336.95, 4.47, 30, Math.PI / 2, 8.93, 1.32, "Roadside Café", fuel, cream)
  site.block(330, 30, 12.78, 23.19, 4.9)
  b.box(348, 5.61, 30, 11.11, 0.83, 23.49, fuel)
  b.box(348, 5.85, 30, 11.27, 0.25, 23.61, paint)
  b.box(348, 5.14, 30, 10.64, 0.31, 23.15, cream)
  for (const z of [23, 30, 37]) {
    b.box(348, 2.52, z, 0.42, 5.02, 0.41, iron)
    b.box(348, 0.18, z, 1.42, 0.32, 4.55, cream)
    for (const side of [-1, 1]) {
      b.box(348, 1.34, z + 1.38 * side, 0.8, 2.16, 1.16, fuel)
      b.box(348, 1.81, z + 1.38 * side, 0.91, 0.86, 1.17, cream)
      b.box(348, 1.93, z + 1.38 * side, 0.99, 0.44, 0.89, iron)
      b.shape("glow", 348, 4.91, z + 1.12 * side, 7.42, 0.12, 0.24, "#ffe6a7")
    }
    site.block(348, z, 1.44, 4.63, 5.72)
  }
  b.column(359, 2.95, 44, 0.46, 5.81, iron)
  for (const side of [-1, 1]) {
    const angle = side > 0 ? 0.35 : Math.PI + 0.35
    signs.board(b, 359, 8.22, 44, angle, 6.61, 2.55, "FUEL", fuel, cream)
    signs.board(b, 359, 6.24, 44, angle, 6.61, 1.23, "OPEN 24 H", iron, paint)
  }
  site.block(359, 44, 0.52, 0.52, 8.88)
}

function motel(site: Site) {
  const { b, signs } = site
  b.box(402, 3.51, -60, 16.21, 7.02, 36.71, "#f4bc94")
  for (const y of [0.16, 3.51, 7.12]) b.box(401.07, y, -60, 19.22, 0.31, 37.17, teal)
  for (let i = -3; i <= 3; i++) {
    const z = -60 + i * 5
    b.box(391.75, 3.57, z + 2.31, 0.19, 7.14, 0.19, cream)
    for (const y of [1.61, 5.09]) {
      b.box(393.81, y, z, 0.31, 2.82, 1.62, teal)
      b.shape("glow", 393.77, y + 0.39, z - 1.76, 0.38, 1.41, 1.33, "#ffdc8d")
    }
  }
  b.box(391.65, 4.81, -60, 0.18, 0.16, 37, cream)
  signs.board(b, 395.26, 8.84, -60, -Math.PI / 2, 19, 3.31, "Canyon Motor Inn", "#a83737")
  site.block(401.16, -60, 19.21, 37.24, 7.3)
  for (const z of [-77, -43]) site.palm(384, z, 7.4)
}

export function canyon(site: Site) {
  const rand = randomSequence(231)
  arch(site)
  station(site)
  motel(site)
  for (let z = -337; z < 350; z += 29) {
    for (const x of [299, 340, 397, 434]) {
      const px = x + rand() * 5.7, pz = z + rand() * 6.25
      const size = 12.44 + rand() * 14.68
      if (onRoad(px, pz, size / 2 + 1.8)) continue
      if (x === 340 && pz > -4 && pz < 116) continue
      if (x === 397 && ((pz < -24 && pz > -106) || (pz > 53 && pz < 108))) continue
      butte(site, px, pz, size, 6.8 + rand() * 15.6)
    }
  }
  for (let i = 0; i < 236; i++) {
    const x = 290 + 158 * rand(), z = 690 * rand() - 345
    if (onRoad(x, z, 3.33) || (z > -28 && z < 53 && x < 367)) continue
    if (site.obstacles.some(o => Math.abs(x - o.x) < o.w / 2 + 2.89 && Math.abs(z - o.z) < o.d / 2 + 2.89)) continue
    if (i % 3 === 0) cactus(site, x, z, 2.76 + rand() * 3.71)
    else {
      site.b.shape("leaf", x, 0.42, z, 2.41, 1.53, 1.81, i % 2 ? honey : "#a9472f", i)
      site.block(x, z, 1.68, 1.21, 0.98)
    }
  }
  for (let z = -303; z < 315; z += 22) {
    if (!onRoad(378.4, z, 2.11)) site.streetlight(378.4, z, -1)
  }
}
