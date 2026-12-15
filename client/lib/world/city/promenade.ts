import { Group } from "three"
import type { Obstacle } from "../types"
import type { Ground } from "./ground"
import { gardens } from "./gardens"
import { Batch, randomSequence, type Shapes } from "./shapes"

const metal = "#264653"
const wood = "#bd6b44"
const honey = "#e6a961"
const olive = "#89ab58"
const chalk = "#fff3d9"
const teal = "#268677"
const tau = Math.PI * 2

export function planter(b: Batch, x: number, z: number, wide: boolean) {
  const width = wide ? 4.58 : 2.28
  b.box(x, 0.25, z, width, 0.5, 1.78, "#c69c75")
  b.box(x, 0.51, z, width + 0.12, 0.12, 1.85, chalk)
  b.box(x, 0.54, z, width - 0.23, 0.14, 1.49, "#765141")
  const n = wide ? 11 : 5
  for (let i = 0; i < n; i++) {
    const px = x + (i - (n - 1) / 2) * 0.38
    const pz = z + (i % 2 ? 0.3 : -0.3)
    b.shape("rock", px, 0.76, pz, 0.94, 0.59, 1.01, i % 2 ? olive : "#508653", i * 2)
    b.shape("leaf", px, 1.03, pz, 0.37, 0.38, 0.43, i % 3 ? "#f67f74" : "#ffdc87")
  }
}

export function palm(b: Batch, x: number, z: number, height: number) {
  b.shape("taper", x, height * 0.5, z, 0.48, height, 0.48, "#a66e4d")
  for (let i = 0; i < 7; i++) b.column(x, height - (i + 1) * 0.34, z, 0.37 + i * 0.012, 0.086, "#c58f63")
  for (let i = 0; i < 11; i++) {
    const a = i * tau / 11 + x
    const dx = Math.sin(a)
    const dz = Math.cos(a)
    const tilt = i % 2 === 0 ? 0.29 : 0.02
    const leaf = ["#5d9c54", "#40905c", "#84b657", "#239078"][i % 4]
    b.shape("leaf", x + dx * 0.95, height + 0.22 + tilt, z + dz * 0.95, 1.06, 0.28, 2.54, leaf, a, 0, -0.22 - tilt)
    b.shape("leaf", x + dx * 1.88, height - 0.06 + tilt * 2, z + dz * 1.88, 1.12, 0.19, 2.09, leaf, a, 0, 0.72)
  }
  for (let i = -1; i <= 1; i++) b.shape("rock", x + i * 0.24, height - 0.21, z + 0.18, 0.41, 0.51, 0.41, "#805137")
}

function tree(b: Batch, height: number, blossom: boolean) {
  b.shape("taper", 0, height * 0.31, 0, 0.47, height * 0.62, 0.47, "#734332")
  for (const side of [-1, 1]) {
    b.beam([0, height * 0.33, 0], [side * 0.96, height * 0.64, 0], 0.18, 0.21, "#734332")
  }
  const hues = blossom ? ["#de7a8b", "#f5969c", "#ffb79f"] : ["#428e62", "#62a35b", "#90b856"]
  for (let i = 0; i < 5; i++) {
    const a = i * tau / 5
    b.shape("rock", Math.sin(a), height * (0.59 + 0.055 * (i % 3)), Math.cos(a), 2.64, 2.95, 2.8, hues[i % 2], a)
  }
  b.shape("rock", 0.13, height * 0.89, 0.2, 2.67, 2.62, 2.58, hues[2], 0.4)
}

export function bench(b: Batch) {
  for (const s of [-1, 1]) {
    b.box(s * 0.82, 0.24, 0, 0.12, 0.47, 0.55, metal)
    b.box(s * 0.82, 0.69, -0.21, 0.1, 0.76, 0.12, metal, 0, 0, -0.16)
  }
  for (let i = 0; i < 3; i++) {
    b.box(0, 0.49, -0.18 + 0.2 * i, 2.08, 0.08, 0.18, honey)
    b.box(0, 0.71 + 0.15 * i, -0.19 - 0.018 * i, 2.08, 0.13, 0.09, wood)
  }
}

function lamp(b: Batch, x: number, z: number) {
  b.column(x, 0.18, z, 0.38, 0.35, metal)
  b.column(x, 0.42, z, 0.24, 0.22, honey)
  b.column(x, 1.93, z, 0.105, 3.35, metal)
  b.box(x, 3.42, z, 0.45, 0.14, 0.45, metal)
  b.shape("glow", x, 3.75, z, 0.38, 0.56, 0.38, "#ffe7a0")
  b.box(x, 4.03, z, 0.55, 0.1, 0.55, metal)
  b.shape("cone", x, 4.22, z, 0.65, 0.3, 0.65, teal)
  b.column(x, 4.39, z, 0.074, 0.22, honey)
}

function festoon(b: Batch, x: number, z: number, span: number) {
  const steps = 18
  const height = (t: number) => 5.93 - 0.67 * Math.sin(t * Math.PI)
  for (let i = 0; i < steps; i++) {
    const a = x + (i * span) / steps
    const y = height(i / steps)
    b.beam([a, y, z], [a + span / steps, height((i + 1) / steps), z], 0.025, 0.025, metal)
    const shade = [teal, "#f37e66", "#fbc65a", "#6199c7", "#fff4c9"][i % 5]
    b.shape("cone", a + 0.16, y - 0.25, z, 0.37, 0.47, 0.094, shade, 0, Math.PI, 0.12)
    b.shape("glow", a + 0.5, y - 0.11, z, 0.09, 0.12, 0.08, "#fff2ad")
  }
}

function chess(b: Batch) {
  const dark = "#47334c", light = chalk
  b.box(0, 0.08, 0, 5.65, 0.16, 5.65, wood)
  for (let i = 0; i < 8; i++) {
    for (let j = 0; j < 8; j++) {
      const x = (i - 3.5) * 0.67, z = (j - 3.5) * 0.67
      b.box(x, 0.17, z, 0.67, 0.04, 0.67, (i + j) % 2 ? "#90755f" : "#ffe5bd")
      if (j >= 2 && j <= 5) continue
      const color = j > 4 ? dark : light
      const h = j === 1 || j === 6 ? 0.35 : i === 4 ? 0.87 : 0.59
      b.column(x, 0.27, z, 0.45, 0.15, color)
      b.shape("taper", x, 0.33 + h / 2, z, 0.31, h, 0.31, color)
      b.shape("rock", x, h + 0.38, z, 0.38, 0.43, 0.38, color)
    }
  }
}

function pavilion(b: Batch) {
  b.column(0, 0.035, 0, 6.86, 0.094, "#dbad80")
  b.column(0, 3.19, 0, 7.23, 0.27, chalk)
  b.shape("cone", 0, 4.19, 0, 7.58, 1.84, 7.58, "#2e857e")
  b.column(0, 5.19, 0, 0.24, 0.55, honey)
  for (let i = 0; i < 8; i++) {
    const a = i * tau / 8
    const x = 2.96 * Math.cos(a), z = 2.96 * Math.sin(a)
    b.column(x, 1.57, z, 0.18, 3.17, chalk)
    b.column(x, 0.31, z, 0.26, 0.61, teal)
    b.column(x, 2.97, z, 0.31, 0.27, honey)
  }
}

function beach(b: Batch, ground: Ground, obstacles: Obstacle[]) {
  for (const x of [20, 26, 32, 43, 49, 63]) {
    const z = x % 3 ? 62 : 65
    const fabric = x % 2 ? "#e56259" : "#4b96b3"
    b.column(x, 1.16, z, 0.083, 2.38, chalk)
    b.shape("cone", x, 2.4, z, 3.75, 0.91, 3.75, fabric)
    b.shape("cone", x, 2.72, z, 1.43, 0.35, 1.43, chalk)
    b.column(x, 2.85, z, 0.1, 0.18, honey)
    ground.shade(x + 1.14, z - 1.14, 1.85, 1.84)
    obstacles.push({ x, z, w: 0.15, d: 0.15 })
    for (const side of [-1, 1]) {
      const center = x + side * 1.04
      b.box(center, 0.33, z + 0.33, 0.87, 0.17, 1.62, chalk)
      b.box(center, 0.64, z - 0.68, 0.87, 0.16, 0.79, fabric, 0, 0, 0.86)
      b.box(center, 0.44, z + 0.43, 0.84, 0.057, 1.32, fabric)
      for (const end of [-1, 1]) b.box(center, 0.13, z + end * 0.62 + 0.33, 0.76, 0.26, 0.12, wood)
      obstacles.push({ x: center, z, w: 0.86, d: 2.06 })
      ground.cast(center, z, 0.88, 2.06, 0.46)
    }
  }
}

export function promenade(parent: Group, shapes: Shapes, ground: Ground, obstacles: Obstacle[]) {
  const b = new Batch()
  const random = randomSequence(27)
  function placeLamp(x: number, z: number) {
    lamp(b, x, z)
    obstacles.push({ x, z, w: 0.32, d: 0.32 })
    ground.cast(x, z, 0.133, 0.133, 4.11)
    ground.shade(x + 2, z - 2, 0.39, 0.34)
  }

  function placeTree(x: number, z: number, pink: boolean) {
    const h = 4.7 + random() * 1.38
    b.place(x, 0, z, random() * tau)
    tree(b, h, pink)
    b.place(0, 0, 0, 0)
    obstacles.push({ x, z, w: 0.42, d: 0.42 })
    ground.cast(x, z, 0.32, 0.32, 3.55)
    ground.shade(x + h * 0.38, z - h * 0.31, 2.52, 2.23)
  }

  function placePalm(x: number, z: number) {
    const h = 4.46 + random() * 1.57
    palm(b, x, z, h)
    obstacles.push({ x, z, w: 0.5, d: 0.5 })
    ground.cast(x, z, 0.34, 0.32, h)
    ground.shade(x + h * 0.55, z - h * 0.55, 2.24, 1.95)
  }

  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) {
      for (const x of [14.7, 37.5]) {
        placeTree(x * s, 10.36 * t, x < 20)
        planter(b, x * s, 10.36 * t, false)
        obstacles.push({x: x * s, z: 10.36 * t, w: 2.3, d: 1.8})
        ground.cast(x * s, 10.36 * t, 2.28, 1.78, 0.58)
      }
      const inner = t > 0 ? 5.75 : 10.5
      placePalm(s * inner, t * 4.28)
      const pole = s < 0 && t < 0 ? 30.9 : 26.5
      placePalm(s * pole, t * 10.36)
      for (const x of [4.79, pole, 48]) {
        placeLamp(x * s, t * 10.5)
        b.column(x * s, 5.17, t * 10.5, 0.075, 1.65, metal)
        b.shape("rock", x * s, 6.06, t * 10.5, 0.26, 0.26, 0.26, honey)
      }
      for (const x of [inner, 19, 32, 44.5]) {
        const z = t * 4.28
        if (x === inner || x === 32) {
          planter(b, x * s, z, false)
          ground.cast(x * s, z, 2.3, 1.86, 0.76)
          obstacles.push({x: x * s, z, w: 2.3, d: 1.86})
        } else {
          b.place(x * s, 0, z, t > 0 ? Math.PI : 0)
          bench(b)
          b.place(0, 0, 0, 0)
          ground.cast(x * s, z, 2.11, 0.74, 0.75)
          obstacles.push({x: x * s, z, w: 2.1, d: 0.74})
        }
      }
      for (const z of [15, 24, 36, 45, 58]) placeLamp(60.14 * s, z * t)
      for (const x of [8, 26, 47]) placeLamp(x * s, 26.6 * t)
      for (const z of [6, 11, 24, 30, 36, 42]) {
        if (s === t && z === 30) continue
        placeTree(s * (z % 12 === 0 ? 60.66 : 65.73), z * t, random() < 0.33)
      }
      festoon(b, 4.79 * s, 10.5 * t, (pole - 4.79) * s)
      festoon(b, pole * s, 10.5 * t, (48 - pole) * s)
    }
    for (const z of [-54, 54]) placeLamp(s * 16.6, z)
    for (const x of [-47, -41, -34, -23]) placeTree(x, 60 + s * 5, random() < 0.42)
    for (const x of [-45, -38, -29, -21, 46, 62]) placeTree(x, -60 + s * 4.6, random() < 0.4)
    for (let x = 21; x <= 57; x += 9) placePalm(x === 57 ? 62 : x, 60 + s * 7.14)
  }
  gardens(b, ground, obstacles)
  beach(b, ground, obstacles)
  b.place(-63, 0, 0, 0)
  chess(b)
  ground.cast(-63, 0, 5.65, 5.65, 0.32)
  obstacles.push({ x: -63, z: 0, w: 5.65, d: 5.65 })
  b.place(63, 0, 0, 0)
  pavilion(b)
  ground.shade(64.82, -1.93, 3.47, 3.48)
  for (let i = 0; i < 8; i++) {
    const a = i * tau / 8
    obstacles.push({ x: 63 + 2.96 * Math.cos(a), z: 2.96 * Math.sin(a), w: 0.24, d: 0.24 })
  }
  b.finish(shapes, parent)
}
