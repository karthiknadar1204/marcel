import { Group, type Mesh } from "three"
import { mountArtwork } from "./artwork"
import type { Furniture } from "../types"
import { Batch, Shapes } from "../city/shapes"
import { blend, blue, brass, ink, linen, oak, sage, walnut } from "./materials"

const palette = ["#bc6e59", "#e9b349", "#5a89a3", "#82a786", "#e2ba99", "#b65441", "#435472"]

function legs(b: Batch, x: number, z: number, height: number, w: number) {
  for (const a of [-1, 1]) for (const c of [-1, 1]) b.box(a * x, height / 2, c * z, w, height, w, walnut)
}

function mug(b: Batch, x: number, y: number, z: number) {
  b.column(x, y + 0.084, z, 0.15, 0.166, linen)
  b.column(x, y + 0.17, z, 0.123, 0.011, "#684533")
  b.box(x + 0.085, y + 0.1, z, 0.078, 0.08, 0.039, linen)
}

function desk(b: Batch, color: string) {
  legs(b, 1.35, 0.49, 0.79, 0.1)
  b.box(0, 0.78, 0, 3, 0.13, 1.3, oak)
  b.box(0, 0.847, 0, 2.99, 0.024, 1.29, "#ebac76")
  b.box(-0.99, 0.38, -0.05, 0.57, 0.71, 1.05, walnut)
  for (let i = 0; i < 3; i++) {
    b.box(-0.99, 0.16 + i * 0.22, 0.481, 0.56, 0.203, 0.047, oak)
    b.box(-0.99, 0.16 + i * 0.22, 0.529, 0.17, 0.04, 0.061, brass)
  }
  b.box(0, 0.89, -0.32, 0.52, 0.066, 0.31, ink)
  b.box(0, 1.03, -0.38, 0.14, 0.29, 0.091, ink)
  b.box(0, 1.44, -0.36, 1.46, 0.85, 0.09, ink)
  b.shape("glow", 0, 1.44, -0.31, 1.36, 0.75, 0.015, blend(color, ink, 0.87))
  b.box(-0.5, 1.43, -0.291, 0.28, 0.71, 0.02, blue)
  for (let i = 0; i < 7; i++) {
    const width = [0.22, 0.61, 0.43, 0.25, 0.72, 0.41, 0.18][i]
    const x = i % 3 === 1 ? -0.15 : -0.28
    b.shape(
      "glow",
      x + width / 2,
      1.69 - i * 0.082,
      -0.285,
      width,
      0.033,
      0.03,
      ["#ffba7a", "#ace2bc", "#ddd7ea"][i % 3],
    )
  }
  b.box(0, 0.88, 0.23, 1.83, 0.025, 0.68, color)
  b.box(-0.13, 0.935, 0.23, 0.93, 0.067, 0.34, ink)
  for (let i = 0; i < 3; i++) b.box(-0.13, 0.973, 0.131 + i * 0.102, 0.86, 0.022, 0.077, "#d6d3c1")
  b.shape("rock", 0.63, 0.945, 0.22, 0.17, 0.12, 0.25, linen)
  mug(b, 1.19, 0.864, 0.26)
  b.box(1.08, 1.09, -0.34, 0.33, 0.46, 0.28, ink)
  for (const y of [1.01, 1.2]) b.shape("post", 1.08, y, -0.19, 0.14, 0.03, 0.14, brass, 0, 0, Math.PI / 2)
  b.column(-1.18, 0.88, -0.36, 0.36, 0.072, blue)
  b.beam([-1.18, 0.92, -0.36], [-1.3, 1.59, -0.34], 0.065, 0.065, brass)
  b.beam([-1.3, 1.59, -0.34], [-0.98, 1.73, -0.19], 0.067, 0.064, brass)
  b.shape("taper", -0.98, 1.6, -0.19, 0.4, 0.29, 0.36, blue)
  b.shape("glow", -0.98, 1.46, -0.19, 0.22, 0.05, 0.18, "#ffe5a0")
}

function sofa(b: Batch, color: string) {
  const fabric = blend(color, "#5b696c", 0.36)
  const piping = blend(fabric, linen, 0.14)
  legs(b, 1.46, 0.49, 0.19, 0.14)
  b.box(0, 0.33, 0, 3.36, 0.33, 1.31, fabric)
  b.box(0, 0.79, -0.51, 3.36, 0.96, 0.29, fabric)
  for (let i = -1; i <= 1; i++) {
    b.box(i * 0.948, 0.571, 0.14, 0.932, 0.23, 1, piping)
    b.box(i * 0.948, 0.56, 0.636, 0.931, 0.032, 0.023, fabric)
    b.box(i * 0.948, 0.99, -0.324, 0.93, 0.67, 0.29, piping, 0, 0, -0.15)
  }
  for (const s of [-1, 1]) {
    b.box(1.565 * s, 0.66, 0, 0.27, 0.6, 1.29, fabric)
    b.box(s * 1.113, 0.965, -0.01, 0.51, 0.54, 0.22, s > 0 ? "#eaa050" : linen, -0.3 * s, -0.33 * s, -0.24)
  }
}

function table(b: Batch, color: string) {
  legs(b, 0.71, 0.31, 0.45, 0.095)
  b.box(0, 0.16, 0, 1.44, 0.063, 0.64, walnut)
  b.box(0, 0.485, 0, 1.8, 0.13, 0.9, oak)
  b.box(0, 0.543, 0, 1.76, 0.028, 0.86, blend(oak, color, 0.55))
  b.box(-0.33, 0.601, 0.06, 0.52, 0.083, 0.33, color, 0.24)
  b.box(-0.37, 0.678, 0.02, 0.4, 0.075, 0.29, linen, 0.067)
  mug(b, 0.48, 0.56, 0.13)
}

function chair(b: Batch, color: string) {
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 0.4
    const x = Math.sin(a),
      z = Math.cos(a)
    b.box(0.19 * x, 0.142, 0.19 * z, 0.065, 0.06, 0.39, ink, a)
    b.shape("rock", 0.35 * x, 0.08, 0.35 * z, 0.15, 0.16, 0.15, ink)
  }
  b.column(0, 0.31, 0, 0.11, 0.4, brass)
  b.box(0, 0.55, 0, 0.75, 0.17, 0.78, ink)
  b.box(0, 0.64, 0, 0.73, 0.11, 0.74, color)
  b.box(0, 0.97, -0.34, 0.71, 0.84, 0.16, ink, 0, 0, -0.073)
  b.box(0, 1.03, -0.26, 0.63, 0.69, 0.13, color, 0, 0, -0.073)
  for (const s of [-1, 1]) {
    b.box(0.388 * s, 0.74, 0, 0.061, 0.37, 0.07, ink)
    b.box(0.388 * s, 0.922, 0, 0.093, 0.059, 0.48, ink)
  }
}

function shelf(b: Batch, color: string) {
  b.box(0, 1.14, -0.31, 2.39, 2.24, 0.11, walnut)
  for (const s of [-1, 1]) b.box(1.146 * s, 1.17, 0, 0.11, 2.34, 0.74, blend(oak, color, 0.55))
  for (let i = 0; i < 5; i++) b.box(0, 0.11 + i * 0.54, 0, 2.29, 0.088, 0.73, "#d69a65")
  for (let j = 0; j < 4; j++) {
    for (let i = 0; i < 12; i++) {
      const x = -1 + i * 0.18
      const bottom = 0.154 + j * 0.54
      if (i === 7 && j === 2) {
        b.shape("taper", x + 0.23, bottom + 0.16, 0.03, 0.36, 0.31, 0.3, linen)
        continue
      }
      if (j === 2 && i >= 6 && i <= 10) continue
      if (j === 0 && (i === 0 || i === 6)) {
        b.box(x + 0.44, bottom + 0.22, 0, 1.05, 0.41, 0.54, "#bba485")
        b.box(x + 0.44, bottom + 0.24, 0.293, 0.27, 0.059, 0.046, ink)
        continue
      }
      if (j === 0) continue
      const h = 0.27 + 0.1 * (Math.sin(i * 4 + j * 2) + 1)
      b.box(x, bottom + h / 2, 0.04, 0.165, h, 0.41, palette[(i + j * 4) % palette.length])
    }
  }
}

function lamp(b: Batch, color: string) {
  b.column(0, 0.054, 0, 0.57, 0.11, walnut)
  b.column(0, 1.16, 0, 0.065, 2.19, brass)
  b.shape("taper", 0, 2.01, 0, 0.68, 0.62, 0.68, blend(color, "#ffdbac", 0.32))
  b.column(0, 2.34, 0, 0.11, 0.12, brass)
  b.shape("glow", 0, 1.7, 0, 0.32, 0.12, 0.32, "#ffefaf")
}

function plant(b: Batch, color: string) {
  b.shape("taper", 0, 0.371, 0, 0.77, 0.71, 0.77, color, 0, Math.PI)
  b.column(0, 0.7, 0, 0.82, 0.11, linen)
  b.column(0, 0.768, 0, 0.71, 0.046, walnut)
  for (let i = 0; i < 13; i++) {
    const a = (i * Math.PI * 2) / 13
    const h = 0.97 + 0.39 * Math.cos(i * 4.84)
    const reach = i % 2 ? 0.39 : 0.19
    const x = reach * Math.sin(a),
      z = reach * Math.cos(a)
    b.beam([0, 0.67, 0], [x, 0.77 + h, z], 0.036, 0.05, "#426945")
    b.shape("leaf", x, 0.75 + h, z, 0.47, h * 0.85, 0.22, [blue, sage, "#487c50"][i % 3], a, 0, reach * 1.47)
  }
}

function bed(b: Batch, color: string) {
  b.box(0, 0.29, 0, 2.28, 0.52, 3.05, walnut)
  b.box(0, 1, -1.43, 2.28, 1.15, 0.17, oak)
  b.box(0, 0.61, 0, 2.21, 0.27, 2.98, linen)
  b.box(0, 0.78, 0.47, 2.24, 0.18, 2.05, color)
  for (const x of [-0.54, 0.54]) b.box(x, 0.85, -1, 1, 0.19, 0.6, linen, 0, 0, -0.12)
  b.box(0, 0.88, 0.94, 2.24, 0.06, 0.35, brass)
}
function arcade(b: Batch, color: string) {
  b.box(0, 0.64, 0, 1.07, 1.28, 1, ink)
  b.box(0, 1.68, -0.16, 1.07, 1, 0.72, ink)
  b.box(0, 1.69, 0.22, 0.88, 0.75, 0.06, blue)
  b.shape("glow", 0, 1.69, 0.254, 0.76, 0.61, 0.02, "#17223b")
  b.box(0, 2.25, -0.05, 1.1, 0.31, 0.99, color)
  b.shape("glow", 0, 2.25, 0.455, 0.9, 0.15, 0.02, "#ffdf70")
  for (const s of [-1, 1]) {
    b.box(0.51 * s, 1.2, -0.1, 0.056, 2.3, 0.83, color)
    b.shape("rock", 0.22 * s, 1.37, 0.34, 0.11, 0.16, 0.11, "#ff715b")
    for (let i = 0; i < 3; i++)
      b.shape("glow", s * (i + 1) * 0.085, 1.61 + i * 0.095, 0.27, 0.08, 0.08, 0.02, "#38e8cc")
  }
  b.box(0, 0.71, 0.52, 0.46, 0.24, 0.035, walnut)
  b.shape("glow", 0, 0.73, 0.55, 0.18, 0.05, 0.018, brass)
}
function planter(b: Batch, color: string) {
  b.box(0, 0.34, 0, 2.79, 0.68, 0.64, blend(oak, color, 0.55))
  b.box(0, 0.67, 0, 2.71, 0.04, 0.56, walnut)
  for (let i = 0; i < 14; i++)
    b.shape(
      "leaf",
      i * 0.18 - 1.16,
      1.05,
      ((i % 3) - 1) * 0.1,
      0.44,
      0.98 + 0.37 * Math.sin(i * 6.9),
      0.31,
      i % 2 ? "#327661" : sage,
      0,
      0.28 * Math.cos(i),
    )
}
function screen(b: Batch, color: string) {
  b.box(0, 0.07, 0, 1.78, 0.14, 0.6, ink)
  b.box(0, 0.55, 0, 0.24, 1, 0.16, ink)
  b.box(0, 1.73, 0, 2.98, 1.69, 0.14, ink)
  b.shape("glow", 0, 1.73, 0.08, 2.8, 1.49, 0.04, blend(color, ink, 0.49))
  for (let i = 0; i < 13; i++)
    b.shape(
      "glow",
      0.185 * (i - 6),
      1.73,
      0.11,
      0.095,
      0.13 + 0.86 * Math.abs(Math.sin(i * 0.7)),
      0.015,
      i % 3 === 0 ? brass : linen,
    )
}
function speaker(b: Batch, color: string) {
  b.box(0, 0.7, 0, 0.64, 1.4, 0.61, blend(color, ink, 0.35))
  for (const y of [0.42, 1.01]) {
    b.shape("post", 0, y, 0.314, 0.5, 0.03, 0.5, "#56616d", 0, 0, Math.PI / 2)
    b.shape("post", 0, y, 0.34, 0.37, 0.04, 0.37, "#191f30", 0, 0, Math.PI / 2)
    b.shape("post", 0, y, 0.37, 0.15, 0.04, 0.15, brass, 0, 0, Math.PI / 2)
  }
}
function counter(b: Batch, color: string) {
  b.box(0, 0.57, 0, 2.7, 1.12, 0.94, color)
  for (let i = -6; i <= 6; i++) b.box(i * 0.204, 0.57, 0.48, 0.125, 0.99, 0.045, oak)
  b.box(0, 1.16, 0, 2.89, 0.13, 1.1, linen)
  b.box(-0.76, 1.52, 0, 0.81, 0.65, 0.74, ink)
  b.box(-0.76, 1.54, 0.38, 0.73, 0.42, 0.05, "#bcc6c5")
  for (let i = 0; i < 3; i++) b.column(0.3 + i * 0.34, 1.36, 0.13, 0.25, 0.26, linen)
}
function bench(b: Batch, color: string) {
  for (const x of [-0.94, 0.94]) b.box(x, 0.32, 0, 0.17, 0.64, 0.69, ink)
  for (const z of [-0.24, 0, 0.24]) b.box(0, 0.65, z, 2.4, 0.13, 0.21, blend(oak, color, 0.55))
}
function pedestal(b: Batch, color: string) {
  b.box(0, 0.56, 0, 0.9, 1.12, 0.9, linen)
  b.box(0, 1.11, 0, 0.95, 0.12, 0.95, brass)
  b.shape("rock", 0, 1.54, 0, 0.69, 0.85, 0.69, color, 0.6, 0.2)
  b.shape("rock", 0.12, 2.05, 0, 0.44, 0.5, 0.44, brass)
}
function poster(b: Batch, color: string) {
  b.box(0, 0.06, 0, 1.24, 0.12, 0.45, walnut)
  b.box(0, 0.22, 0, 0.15, 0.37, 0.1, brass)
  b.box(0, 1.35, 0, 1.6, 2.1, 0.12, color)
  b.box(0, 1.35, 0.064, 1.46, 1.95, 0.01, linen)
  b.shape("post", -0.14, 1.62, 0.072, 0.75, 0.006, 0.75, color, 0, 0, Math.PI / 2)
  b.box(0.25, 1.05, 0.074, 0.55, 0.83, 0.005, brass)
  b.box(-0.26, 0.84, 0.074, 0.47, 0.41, 0.005, blue)
}

export const objects = {
  poster,
  desk,
  chair,
  lamp,
  sofa,
  plant,
  table,
  shelf,
  bed,
  arcade,
  planter,
  screen,
  speaker,
  counter,
  bench,
  pedestal,
}

export function furnishing(group: Group, color: string, screens?: Mesh[]) {
  const models = new Group()
  group.add(models)
  let shapes = new Shapes()
  const art = new Map<Group, { image: string; dispose: () => void }>()
  let signature = ""

  function clear() {
    screens?.forEach(screen => screen.removeFromParent())
    for (const frame of art.values()) frame.dispose()
    art.clear()
    shapes.dispose()
    models.clear()
  }

  return {
    models,
    arrange(items: Furniture[]) {
      const key = items.map(item => item.kind + (item.color ?? "")).join(",")
      if (key !== signature) {
        if (signature) {
          clear()
          shapes = new Shapes()
        }
        for (const item of items) {
          const object = new Group()
          object.name = item.kind
          if (item.kind !== "rug") {
            const b = new Batch()
            objects[item.kind](b, item.color ?? color)
            b.finish(shapes, object)
          }
          models.add(object)
        }
        signature = key
      }
      let slot = 0
      items.forEach((item, i) => {
        const object = models.children[i] as Group
        object.userData.piece = i
        object.position.set(item.x, 0.02, item.z)
        object.rotation.y = (-item.turn * Math.PI) / 2
        object.scale.setScalar(item.scale ?? 1)
        if (screens && item.kind === "screen" && !item.image) {
          const screen = screens[slot++]
          if (screen && screen.parent !== object) object.add(screen)
        }
        const current = art.get(object)
        if (current?.image === item.image) return
        current?.dispose()
        art.delete(object)
        const dispose = mountArtwork(object, item)
        if (dispose && item.image) art.set(object, { image: item.image, dispose })
      })
      if (screens) for (; slot < screens.length; slot++) screens[slot].removeFromParent()
    },
    dispose: clear,
  }
}
