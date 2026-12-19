import { neighbourhoods, plotsPerNeighbourhood } from "../layout"
import type { Batch } from "./shapes"

const cream = "#fff2dc"
const ink = "#243850"
const neon = ["#45f8ff", "#ff5fc9", "#947dff", "#8affcd"]
const candy = ["#f26943", "#467cca", "#029e97", "#9554d5", "#e53983"]
const marine = ["#007275", "#386982", "#d36138", "#487bf6", "#148476"]
const glass = ["#316785", "#1b4768", "#326b78", "#417688", "#314c72"]
const paint = ["#bc5762", "#158578", "#9756a0", "#cb603b", "#287b9a"]
const colors = { saas: glass, ai: ["#333973", "#613383", "#383868", "#1d465e"], creative: paint, games: candy, opensource: marine }

function theme(slot: number) {
  return neighbourhoods[Math.floor(slot / plotsPerNeighbourhood)]?.id
}

export function accent(slot: number) {
  const shades = colors[theme(slot)] ?? paint
  return shades[slot % shades.length]
}

export function cladding(slot: number, plaster: string) {
  switch (theme(slot)) {
    case "saas": return "#abc1c6"
    case "ai": return "#231f48"
    case "games": return "#323456"
    case "opensource": return slot % 2 === 0 ? "#c18460" : "#99afaf"
    default: return plaster
  }
}

function glassHouse(b: Batch, slot: number) {
  const stories = 1 + slot % 4
  const height = stories * 2.52
  const tone = accent(slot)
  const mid = 4.7 + height / 2
  b.box(0, mid, 0, 9.7, height, 9.4, tone)
  for (let i = 0; i < stories; i++) {
    const y = 4.7 + i * 2.52
    b.box(0, y, 0, 9.96, 0.28, 9.73, cream)
    b.box(0, y + 0.38, 0, 9.79, 0.61, 9.52, ink)
    b.box(0, y + 2.01, 0, 9.78, 0.35, 9.48, "#7ab4c5")
    if (i % 3 !== 0) b.shape("glow", (i % 3 - 1.5) * 3.22, y + 1.26, 0, 1.39, 1.19, 9.64, "#ffdda7")
  }
  for (let j = -3; j <= 3; j++) {
    const w = Math.abs(j) === 3 ? 0.36 : 0.1
    b.box(1.53 * j, mid, 0, w, height, 9.79, cream)
    b.box(0, mid, j * 1.46, 9.86, height, w, cream)
  }
  const top = 4.7 + height
  b.box(0, top, 0, 10.34, 0.36, 10.12, cream)
  b.box(0, top + 0.84, -1, 6.6, 1.52, 5.6, "#839097")
  for (let j = 0; j < 3; j++) b.box(0, top + 0.47 + j * 0.36, -1, 6.8, 0.17, 5.8, ink)
  if (slot % 3 === 0) {
    b.column(2.46, top + 2.54, -0.5, 0.13, 2.76, ink)
    b.shape("glow", 2.46, top + 4, -0.5, 0.27, 0.27, 0.27, "#ff6d6f")
  }
  return top + (slot % 3 === 0 ? 4.2 : 1.6)
}

function neonLoft(b: Batch, slot: number) {
  const color = neon[slot % neon.length]
  const light = neon[(slot + 1) % neon.length]
  const dark = "#161b37"
  const n = 2 + slot % 3
  for (const side of [-1, 1]) {
    b.box(side * 4.93, 2.32, 4.96, 0.35, 4.7, 0.32, dark)
    b.shape("glow", side * 4.93, 2.32, 5.14, 0.113, 4.45, 0.05, color)
  }
  for (let i = 0; i < n; i++) {
    const y = 4.74 + i * 2.29
    const offset = (i % 2 ? -0.36 : 0.36) * (slot % 2 ? 1 : -1)
    b.box(offset, y + 1.14, 0, 9.3, 2.21, 9.53, dark)
    b.box(offset, y + 0.31, 0, 9.38, 0.31, 9.68, "#554984")
    b.box(offset, y + 1.37, 0, 8.83, 1.27, 9.65, "#33365c")
    b.shape("glow", offset, y, 0, 9.49, 0.13, 9.86, i % 2 ? light : color)
    for (let j = 0; j < 4; j++) {
      const x = offset + j * 0.5 - 3.47
      b.shape("glow", x, y + 1.27, 0, 0.18, 1.19, 9.87, i % 2 ? color : light, 0, -0.37)
    }
  }
  const top = 4.75 + n * 2.29
  b.box(0, top, 0, 9.98, 0.28, 9.95, dark)
  b.shape("glow", 0, top + 0.15, 0, 9.68, 0.12, 9.73, color)
  for (let i = 0; i < 3; i++) b.box(0, top + 0.29 + i * 0.54, 0, 8 - i * 1.73, 0.56, 8 - i * 1.74, dark)
  b.shape("glow", 0, top + 1.79, 0, 3.35, 0.14, 3.35, light)
  return top + 1.9
}

const pixelArt = [
  ["0110110", "1111111", "1111111", "0111110", "0011100", "0001000"],
  ["0001000", "0101010", "1111111", "1111111", "0111110", "0111110"],
  ["0011100", "0111110", "1101101", "1111111", "1111111", "1010101"],
  ["0011100", "0111110", "1101011", "1111111", "0111110", "0011100"],
]

function gameHouse(b: Batch, slot: number) {
  const color = accent(slot)
  const gold = "#ffdb64"
  const shade = slot % 2 ? "#393759" : "#252342"
  b.box(0, 6.45, 0, 9.6, 3.54, 9.88, shade)
  b.box(0, 6.43, 0, 8.98, 2.84, 9.97, "#101733")
  for (const side of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      b.box(side * (4.85 - k * 0.51), 6.29 + 0.51 * k, 0, 0.48, 4.48, 10.13, k === 1 ? shade : color)
    }
    for (let k = 0; k < 7; k++) {
      b.shape("glow", side * 4.85, 0.52 + k * 0.52, 5.03, 0.26, 0.26, 0.28, k % 2 ? cream : gold)
    }
    b.box(side * 2.26, 6.38, 0, 1.2, 0.38, 10.06, color)
    b.box(side * 2.26, 6.38, 0, 0.38, 1.2, 10.06, color)
  }
  const art = pixelArt[slot % pixelArt.length]
  for (const [y, row] of art.entries()) {
    for (const [x, bit] of [...row].entries()) {
      if (bit === "1") b.shape("glow", (x - 3) * 0.39, 7.39 - y * 0.39, 0, 0.391, 0.391, 10.04, gold)
    }
  }
  for (let i = 0; i < 3; i++) b.box(0, 8.25 + i * 0.52, 0, 9 - i * 1.04, 0.52, 9.89 - i, i === 1 ? shade : color)
  return 9.6
}

function boathouse(b: Batch, slot: number) {
  const color = accent(slot)
  const dark = "#314455"
  const rust = slot % 2 ? "#c26749" : dark
  b.box(0, 5.72, 0, 9.98, 2.03, 9.65, color)
  for (let k = -5; k <= 5; k++) b.box(0.87 * k, 5.72, 0, 0.09, 2.02, 9.72, dark)
  for (let k = -2; k <= 2; k++) b.box(k * 1.65, 5.61, 0, 1.27, 1.29, 9.77, "#78a4af")
  for (const s of [-1, 1]) {
    b.box(0, 5.61 + s * 0.71, 0, 9.41, 0.13, 9.93, cream)
    b.box(s * 2.49, 7.67, 0, 5.68, 0.37, 10.36, rust, 0, -s * 0.4)
    b.box(s * 2.49, 7.64, 0, 5.65, 0.19, 10.55, cream, 0, -s * 0.4)
    b.box(s * 4.84, 3.31, 4.95, 0.32, 6.63, 0.27, dark)
    b.box(s * 4.84, 0.74, 4.95, 0.36, 0.72, 0.32, "#fdc743")
  }
  for (let k = 0; k < 6; k++) b.box(0, 6.74 + k * 0.31, 0, 8.81 - 1.43 * k, 0.32, 9.74, color)
  b.shape("post", 0, 7.55, 0, 1.33, 9.9, 1.33, cream, 0, 0, Math.PI / 2)
  b.shape("post", 0, 7.55, 0, 1.04, 9.93, 1.04, dark, 0, 0, Math.PI / 2)
  b.box(0, 7.55, 0, 0.11, 1.05, 9.97, cream)
  b.box(0, 7.55, 0, 1.05, 0.11, 9.97, cream)
  return 9.1
}

export function facade(b: Batch, slot: number) {
  switch (theme(slot)) {
    case "saas": return glassHouse(b, slot)
    case "ai": return neonLoft(b, slot)
    case "games": return gameHouse(b, slot)
    case "opensource": return boathouse(b, slot)
    case "creative": return 4.7
  }
}
