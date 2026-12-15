import { bench, planter } from "../promenade"
import { randomSequence } from "../shapes"
import { type Site, cream, honey, iron, coral, teal, glass } from "./site"

const pink = "#da6570"
const yellow = "#ffbd44"
const surf = "#248ab1"
const shades = [pink, surf, teal, coral, "#8569b9", "#db8432"]

function resortHotel(site: Site, x: number, z: number, side: number, accent: string, floors: number) {
  const { b } = site
  b.place(x, 0, z, side > 0 ? 0 : Math.PI)
  const h = 3.48 + floors * 3.1
  b.box(0, h / 2, 0, 20.11, h, 14, cream)
  b.box(0, 1.46, 0, 19.73, 2.85, 14.25, glass)
  for (let i = 0; i < floors; i++) {
    const y = 4.86 + 3.1 * i
    b.box(0, y, 0, 20.31, 2.24, 14.23, "#377f96")
    b.box(0, y - 1.29, 0, 21.64, 0.38, 16.3, accent)
    b.box(0, y - 0.58, 0, 21.48, 0.79, 16.18, cream)
    b.box(0, y - 0.09, 0, 21.56, 0.13, 16.31, iron)
    for (let j = -2; j <= 2; j++) b.box(j * 4.24, y + 0.31, 0, 0.32, 2.19, 14.47, cream)
  }
  b.box(0, h, 0, 21.7, 0.52, 15.79, cream)
  b.box(0, h + 0.46, 0, 21.19, 0.4, 15.4, accent)
  b.box(0, h + 1.09, 0, 6.26, 1.41, 8.76, cream)
  b.box(0, h + 2.04, 0, 7.16, 0.6, 9.27, accent)
  for (const s of [-1, 1]) {
    b.box(s * 9.86, 1.51, 0, 0.82, 3.19, 14.84, accent)
    b.box(s * 2.61, 1.49, 8.32, 0.26, 3.09, 0.26, cream)
  }
  b.box(0, 1.4, 7.19, 4.24, 2.91, 0.26, iron)
  b.box(0, 1.37, 7.43, 0.17, 2.74, 0.09, honey)
  b.box(0, 3.08, 8.09, 6.96, 0.54, 2.66, accent)
  b.shape("glow", 0, 2.8, 9.26, 6.12, 0.15, 0.16, "#ffe7ac")
  b.place(0, 0, 0, 0)
  site.block(x, z, 20.34, 14.58, h + 0.36)
  site.block(x, z + side * 8, 5.66, 1.16, 2.53)
}

function oceanDrive(site: Site) {
  const { b, signs } = site
  const shops = ["Coral Club", "Sunrise", "Casa Azul", "Bayside", "Solstice", "La Dune", "Riviera"]
  for (let i = 0; i < shops.length; i++) {
    const x = -116 + i * 31.63
    for (const side of [-1, 1]) {
      const z = side > 0 ? 295 : 349
      const accent = shades[(i + (side > 0 ? 0 : 2)) % shades.length]
      resortHotel(site, x, z, side, accent, 2 + (i + side + 1) % 4)
      if (side > 0) signs.board(b, x, 3.24, z + 9.53, 0, 6.8, 1.08, shops[i], accent)
      const treeX = x + 12
      site.palm(treeX, 320 - side * 11, 6.2 + Math.cos(i))
      b.place(treeX - 3.9, 0, 320 - side * 11, side > 0 ? 0 : Math.PI)
      bench(b)
      b.place(0, 0, 0, 0)
      site.block(treeX - 3.9, 320 - side * 11, 2.13, 0.72, 0.94)
    }
  }
  for (const direction of [-1, 1]) {
    b.column(60, 4.11, 320 + direction * 8.44, 0.31, 8.22, iron)
    b.column(60, 0.61, 320 + direction * 8.44, 0.68, 1.29, teal)
    site.block(60, 320 + direction * 8.44, 0.56, 0.56, 8.23)
    signs.board(b, 60 + direction * 0.32, 7.14, 320, direction * Math.PI / 2, 12.9, 2.11, "Sunset Keys", "#15777c")
  }
  b.box(60, 7.53, 320, 0.31, 0.26, 17.16, iron)
  b.shape("glow", 60, 6, 320, 0.64, 0.14, 12.87, "#ffd284")
  for (let x = -114; x <= 36; x += 30) {
    for (const s of [-1, 1]) {
      b.column(x, 3.57, 320 + s * 8.1, 0.2, 7.14, iron)
      site.block(x, 320 + s * 8.1, 0.24, 0.24, 7.18)
    }
    for (let i = 0; i < 16; i++) {
      const z = 311.9 + i * 1.0125
      const h = (n: number) => 7.12 - 1.48 * Math.sin(n / 16 * Math.PI)
      b.beam([x, h(i), z], [x, h(i + 1), z + 1.0125], 0.061, 0.059, iron)
      b.shape("cone", x, h(i) - 0.38, z, 0.18, 0.78, 0.74, shades[i % 6], 0, Math.PI)
      b.shape("glow", x, h(i) - 0.08, z + 0.45, 0.14, 0.13, 0.13, "#fff29f")
    }
  }
}

function boat(site: Site, x: number, z: number, color: string) {
  const { b } = site
  b.box(x, 0.39, z, 7.63, 0.48, 2.43, cream)
  b.box(x, 0.16, z, 7.11, 0.24, 2.22, color)
  b.box(x, 0.67, z, 6.99, 0.12, 2.21, honey)
  b.box(x + 1.46, 1.08, z, 2.44, 0.82, 1.81, cream)
  b.box(x + 1.46, 1.19, z, 2.29, 0.37, 1.94, iron)
  b.column(x, 5.35, z, 0.13, 9.61, cream)
  b.shape("cone", x - 1.74, 5.51, z, 3.66, 7.34, 0.39, color, 0, -0.39)
  b.shape("cone", x + 1.49, 5.22, z, 3.11, 6.48, 0.43, cream, 0, 0.34)
  b.box(x + 0.67, 9.56, z, 1.34, 0.67, 0.09, coral)
}

function boardwalk(site: Site) {
  const { b } = site
  const rand = randomSequence(644)
  b.box(1, 0.015, 417, 375, 0.069, 7.21, "#c28458")
  for (let i = 0; i < 253; i++) {
    const x = -185.4 + i * 1.477
    b.box(x, 0.047, 417, 1.42, 0.031, 7.19, i % 2 ? "#e0a974" : "#dca075")
  }
  for (let i = 0; i < 22; i++) {
    const x = -178 + i * 16.66, z = 408 + rand() * 2.8
    const shade = shades[i % 6]
    if (i % 2 === 0) site.palm(x - 5.84, 412, 6.4 + rand())
    b.column(x, 1.72, z, 0.14, 3.49, iron)
    b.shape("cone", x, 3.08, z, 5.83, 1.35, 5.83, shade)
    b.shape("cone", x, 3.5, z, 2.21, 0.58, 2.21, cream)
    b.box(x - 1.14, 0.041, z, 1.42, 0.081, 3.68, cream)
    b.box(x + 1.14, 0.041, z, 1.42, 0.081, 3.68, shade)
    site.block(x, z, 0.17, 0.17, 3.38)
    site.ground.shade(x + 1.67, z - 1.67, 2.73, 2.73)
  }
  for (let i = 0; i < 10; i++) {
    const x = -171 + i * 37.39
    for (const side of [-1, 1]) {
      const dx = x + side * 7.18
      b.column(dx, 0.59, 429.14, 0.46, 1.21, iron)
      b.column(dx, 1.26, 429.14, 0.49, 0.22, cream)
      site.block(dx, 429.14, 0.49, 0.48, 1.31)
    }
    boat(site, x, 430.66, shades[i % 6])
  }
}

function beachHut(site: Site, x: number, z: number, accent: string) {
  const { b } = site
  b.box(x, 1.73, z, 8.2, 3.48, 8, accent)
  b.box(x, 3.5, z, 9.2, 0.28, 9, cream)
  b.shape("cone", x, 4.66, z, 11.73, 2.34, 11.72, "#c78c4a")
  b.box(x, 1.77, z, 6.74, 1.98, 8.21, iron)
  b.box(x, 1.74, z, 0.16, 2.28, 8.33, cream)
  b.box(x, 2.96, z, 8.91, 0.17, 10.98, "#cc784d")
  site.block(x, z, 8.26, 8.23, 4.96)
}

export function beachfront(site: Site) {
  oceanDrive(site)
  boardwalk(site)
  for (let i = 0; i < 11; i++) {
    const x = -124 + i * 20.14
    beachHut(site, x, 246, shades[i % 6])
    site.palm(x + 7.6, 251, 5.92)
  }
  for (let i = 0; i < 4; i++) {
    const z = [251, 289, 347, 365][i]
    const x = i % 2 ? -174 : 127
    resortHotel(site, x, z, 1, shades[i], 4)
    site.palm(x + 13.81, z + 10.34, 7.28)
  }
  for (let i = 0; i < 7; i++) {
    const x = -116 + i * 31.63
    if (x > -101 && x < 51) continue
    site.palm(x, 370, 7.16)
    planter(site.b, x, 370, true)
    site.block(x, 370, 4.63, 1.81, 0.7)
  }
}

export function sailRock(site: Site) {
  const { b, signs } = site
  for (const side of [-1, 1]) {
    b.shape("rock", -336 + side * 18, 1.27, 340, 14.86, 4.81, 17.63, "#ac816c", side)
    site.block(-336 + side * 18, 340, 12.54, 13.63, 4.5)
    b.box(-336 + side * 9.54, 3.55, 330, 0.24, 7.21, 0.23, iron)
    site.block(-336 + side * 9.54, 330, 0.3, 0.3, 7.21)
  }
  b.box(-336, 6.33, 330, 19.4, 0.28, 0.31, honey)
  signs.board(b, -336, 6.38, 329.65, Math.PI, 10.66, 1.91, "Sail Rock", teal)
  b.column(-336, 0.36, 344, 17.24, 0.78, cream)
  b.column(-336, 0.85, 344, 15.46, 0.26, surf)
  b.column(-336, 10.67, 344, 0.33, 19.31, iron)
  b.shape("cone", -339.44, 10.43, 344, 7.87, 16.13, 2.21, cream, 0, -0.38)
  b.shape("cone", -332.1, 8.73, 344, 8.13, 12.63, 2.17, yellow, 0, 0.43)
  b.box(-334.63, 19.65, 344, 2.73, 1.38, 0.14, coral)
  site.block(-336, 344, 14.58, 14.58, 15)
  for (let i = 0; i < 4; i++) site.palm(-367, 292 + 6.3 * i, 6.26 + i * 0.31)
  beachHut(site, -309, 303, pink)
}
