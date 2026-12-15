import type { Obstacle } from "../types"
import type { Ground } from "./ground"
import { Batch, randomSequence } from "./shapes"

const tau = Math.PI * 2
const mint = "#518f64"
const dark = "#28675c"
const honey = "#e3ad74"
const petals = ["#ff8094", "#ffc230", "#ed7566", "#fcf4d1", "#c387e1", "#fb9b73"]

function pond(b: Batch) {
  b.shape("post", 0, 0.048, 0, 5.84, 0.1, 9.3, "#c59d72")
  b.shape("post", 0, 0.1, 0, 5.42, 0.044, 8.93, "#429e9f")
  b.shape("post", 0, 0.13, 0, 4.66, 0.029, 7.64, "#69bbb4")
  const random = randomSequence(453)
  for (let i = 0; i < 30; i++) {
    const a = tau * i / 30
    const x = 2.74 * Math.cos(a), z = 4.34 * Math.sin(a)
    const h = 0.31 + random() * 0.37
    b.shape("leaf", x, 0.13, z, 0.82, h, 1.01, i % 2 ? "#ada493" : "#e6c8a4", a)
    if (i % 3 === 1) continue
    b.shape("post", x * 0.81, 0.165, z * 0.81, 0.55, 0.038, 0.56, mint)
    if (i % 2) b.shape("leaf", x * 0.81, 0.26, z * 0.81, 0.32, 0.33, 0.32, "#ffb7ae")
  }
  for (const s of [-1, 1]) {
    b.shape("post", 0, 0.15, s, 1.38, 0.026, 0.97, "#98dfcc")
    b.shape("rock", 0, 0.32, s, 0.93, 0.41, 0.48, "#fdf5dd")
    b.shape("rock", s * 0.34, 0.56, s, 0.47, 0.46, 0.42, "#fff9eb")
    b.box(s * 0.55, 0.52, s, 0.27, 0.063, 0.19, "#ed9437")
    for (const t of [-1, 1]) b.box(s * 0.41, 0.59, s + t * 0.163, 0.053, 0.055, 0.052, "#402f25")
  }
}

function topiary(b: Batch) {
  b.shape("post", 0, 0.13, 0, 5.56, 0.29, 8.85, "#b27557")
  b.shape("post", 0, 0.34, 0, 5.36, 0.19, 8.63, dark)
  for (let i = 0; i < 32; i++) {
    const a = i / 32 * tau
    const x = 2.29 * Math.cos(a), z = 3.69 * Math.sin(a)
    b.shape("leaf", x, 0.67, z, 1.12, 0.96, 1.22, i % 2 ? "#90ba61" : "#669d55", a)
    b.shape("leaf", x, 1.08, z, 0.47, 0.5, 0.48, petals[i % petals.length], a)
    b.shape("leaf", x * 0.65, 0.81, z * 0.65, 0.61, 0.77, 0.72, petals[(i + 3) % petals.length], a)
  }
  b.column(0, 1.16, 0, 0.44, 1.91, "#7a4b32")
  for (let i = 0; i < 3; i++) b.shape("rock", 0, 2.23 + i, 0, 2.31 - i * 0.39, 1.62, 2.46 - i * 0.41, [dark, mint, "#83bd57"][i])
}

function pergola(b: Batch) {
  for (const side of [-1, 1]) {
    for (let i = -1; i <= 1; i++) {
      b.box(side * 2.44, 1.69, i * 3, 0.29, 3.38, 0.29, "#b07356")
      b.box(side * 2.44, 0.34, i * 3, 0.46, 0.71, 0.46, "#f4e6cf")
      b.beam([side * 2.43, 2.54, i * 3], [side * 1.61, 3.33, i * 3], 0.19, 0.16, honey)
    }
    b.box(side * 2.44, 3.28, 0, 0.33, 0.3, 7.62, honey)
  }
  for (let i = 0; i < 11; i++) {
    const z = 0.68 * (i - 5)
    b.box(0, 3.51, z, 6.08, 0.18, 0.43, "#eaaf73")
    for (const side of [-1, 1]) {
      b.shape("rock", side * 2.45, 3.82, z, 1.79, 0.99, 1.27, i % 2 ? mint : dark, i)
      b.shape("leaf", side * 3.19, 3.29, z, 0.64, 1.05 + Math.cos(i) * 0.61, 0.54, i % 2 ? "#b07abc" : "#c797d6")
    }
  }
}

export function gardens(b: Batch, ground: Ground, obstacles: Obstacle[]) {
  for (const x of [-63, 63]) {
    for (const z of [-18, 18]) {
      const isPond = x * z < 0
      b.place(x, 0, z, 0)
      if (isPond) pond(b)
      else topiary(b)
      ground.shade(x + 0.24, z - 0.24, 2.88, 4.6)
      if (!isPond) ground.shade(x + 1.6, z - 1.64, 1.09, 1.31)
      obstacles.push({ x, z, w: 5.42, d: 6.99 }, { x, z, w: 3.2, d: 8.79 })
    }
  }
  b.place(-31, 0, 60, 0)
  pergola(b)
  for (const s of [-1, 1]) {
    for (const z of [57, 60, 63]) {
      const x = -31 + s * 2.44
      ground.cast(x, z, 0.32, 0.32, 3.36)
      obstacles.push({ x, z, w: 0.42, d: 0.42 })
    }
  }
  for (let i = 0; i < 11; i++) ground.cast(-29.02, 58.48 + 0.68 * (i - 5), 6.08, 0.4, 0.08)
  b.place(0, 0, 0, 0)
}
