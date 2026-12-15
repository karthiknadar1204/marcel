import { Group, type Vector3 } from "three"
import { defaultFurniture } from "../interior/furniture"
import { objects } from "../interior/objects"
import type { Studio } from "../types"
import { lots, landmarks, neighbourhoods, plotsPerNeighbourhood, type Lot } from "../layout"
import { Ground } from "./ground"
import { Batch, Shapes } from "./shapes"
import { accent, cladding, facade } from "./facades"

const pearl = "#fff2dc"
const ink = "#1d3c48"
const copper = "#c87f4a"
const leaves = "#54936a"
const windows = ["#44829a", "#5c95a8", "#355365", "#3e687b"]
const plaster = ["#efcb95", "#ec9f85", "#b5d9ce", "#e5d4bc", "#95c4cb", "#edb192", "#c4afd4", "#f6d57e"]
const rooftops = ["#446174", "#bc5e42", "#386e72", "#837379"]

function interior(b: Batch, color: string) {
  b.box(0, 1.64, 3.36, 9.48, 3.28, 0.1, "#254153")
  b.box(0, 0.14, 4.13, 9.46, 0.3, 1.58, "#bd865f")
  b.box(-2.63, 1.79, 4.1, 2.82, 1.7, 0.14, ink)
  b.box(-2.63, 0.81, 3.96, 0.3, 0.47, 0.18, ink)
  b.box(-2.63, 0.7, 4.02, 3.44, 0.26, 0.95, copper)
  b.box(3.1, 1.67, 3.64, 1, 1.62, 0.16, ink)
  b.box(2.83, 0.8, 4.03, 3.16, 0.18, 1.05, "#dfa263")
  for (let i = 0; i < 4; i++) {
    b.box(1.39 + i * 0.17, 1.1, 4.21, 0.14, i === 2 ? 0.7 : 0.48, 0.45, [color, pearl, copper, "#dba54b"][i])
  }
  b.shape("taper", 3.95, 1.15, 4.39, 0.48, 0.53, 0.48, pearl, 0, Math.PI)
  b.shape("leaf", 3.83, 1.72, 4.35, 0.4, 0.99, 0.4, leaves, 0, 0.4)
  b.shape("leaf", 4.06, 1.64, 4.39, 0.32, 0.86, 0.42, "#90b759", 0, -0.54)
  b.box(0, 1.52, 4.74, 2.12, 2.98, 0.12, ink)
  for (const side of [-1, 1]) {
    b.box(side * 0.501, 1.54, 4.84, 0.92, 2.72, 0.08, "#457288")
    b.box(side * 0.2, 1.37, 4.934, 0.065, 0.65, 0.062, "#ffd383")
    b.box(side * 0.501, 2.06, 4.89, 0.94, 0.085, 0.065, ink)
    b.box(side * 2.72, 0.39, 4.79, 3.36, 0.78, 0.18, color)
    b.box(side * 2.72, 0.8, 4.84, 3.42, 0.092, 0.27, pearl)
    b.box(side * 1.08, 1.55, 4.79, 0.12, 3.12, 0.16, ink)
    b.box(side * 2.68, 2.94, 4.8, 3.37, 0.16, 0.19, ink)
    b.box(side * 4.48, 1.53, 4.91, 0.49, 3.08, 0.21, pearl)
    b.shape("taper", side * 2.56, 2.84, 4.11, 0.44, 0.33, 0.44, "#ffd396")
    b.column(side * 2.56, 3.13, 4.11, 0.036, 0.29, ink)
  }
}

function canopy(b: Batch, slot: number, color: string) {
  const striped = slot % 3 === 1 || slot === landmarks[1].slot
  if (striped) {
    for (let i = -8; i <= 8; i++) {
      const fabric = i % 2 === 0 ? color : pearl
      b.box(i * 0.52, 3, 5.25, 0.522, 0.14, 1.21, fabric, 0, 0, 0.36)
      b.box(i * 0.52, 2.71, 5.8, 0.522, 0.24, 0.08, fabric)
    }
  } else {
    b.box(0, 3.09, 5.11, 9.14, 0.27, 1.06, color)
    b.box(0, 2.965, 5.12, 9.13, 0.05, 1.11, pearl)
    b.box(0, 2.946, 5.47, 8.4, 0.05, 0.06, "#ffc17c")
  }
  b.box(4.42, 3.8, 5.4, 0.12, 0.1, 1.16, ink)
  b.box(4.42, 3.24, 5.48, 0.15, 0.95, 0.95, ink)
}

function store(b: Batch, slot: number) {
  const color = accent(slot)
  const wall = cladding(slot, plaster[(slot + Math.floor(slot / 8) * 3) % 8])
  b.box(0, 2.25, -0.79, 9.66, 4.5, 8.2, wall)
  b.box(0, 0.2, -0.79, 9.76, 0.4, 8.32, "#967c71")
  for (const side of [-1, 1]) {
    b.box(side * 4.64, 1.63, 4.05, 0.38, 3.25, 1.68, wall)
    b.box(side * 4.88, 2.55, 0, 0.1, 2.78, 2.78, pearl)
    b.box(side * 4.64, 2.25, -4.83, 0.43, 4.5, 0.23, pearl)
    b.box(side * 2.89, 2.08, -4.92, 2.25, 1.73, 0.16, ink)
    b.box(side * 2.89, 2.08, -5.01, 2.07, 1.55, 0.06, "#6694a2")
    b.box(side * 2.89, 1.22, -5.05, 2.29, 0.17, 0.26, pearl)
  }
  b.box(0, 1.36, -4.92, 1.81, 2.72, 0.14, "#5c736f")
  b.box(0, 3.88, 4.1, 9.7, 1.34, 1.61, wall)
  b.box(0, 3.88, 4.88, 8.62, 1.18, 0.16, pearl)
  b.box(0, 4.59, 0, 10.06, 0.27, 10.06, pearl)
  b.box(0, 4.39, 0, 9.77, 0.13, 9.79, "#916f61")
  interior(b, color)
  canopy(b, slot, color)
}

function windowsAt(b: Batch, slot: number, y: number, floor: number) {
  const balcony = (slot + floor) % 3 !== 0
  const color = plaster[(slot + Math.floor(slot / 8) * 3) % 8]
  b.box(0, y, 0, 9.38, 2.91, 9.33, color)
  b.box(0, y + 1.46, 0, 9.78, 0.19, 9.7, pearl)
  for (let i = -1; i <= 1; i++) {
    const x = i * 2.96
    const glass = windows[(slot + i + floor + 1) % 4]
    b.box(x, y, 0, 2.1, 2.19, 9.45, pearl)
    b.box(x, y, 0, 1.86, 1.98, 9.55, glass)
    b.box(x, y + 0.45, 0, 1.9, 0.087, 9.62, ink)
    b.box(x, y, 0, 0.087, 1.98, 9.62, ink)
    b.box(x, y - 1.09, 0, 2.32, 0.12, 9.88, pearl)
    b.box(0, y, x, 9.48, 1.91, 1.85, glass)
    b.box(0, y - 0.97, x, 9.66, 0.11, 2.05, pearl)
    if (balcony) {
      b.box(x, y - 0.94, 4.97, 2.25, 0.34, 0.63, "#b87549")
      b.box(x, y - 0.7, 4.97, 2.14, 0.29, 0.53, leaves)
      for (let j = -2; j <= 2; j++) {
        b.shape("leaf", x + j * 0.4, y - 0.54, 5, 0.38, 0.35, 0.33, (j + slot) % 2 ? "#ffb480" : "#ffdfca")
      }
    }
  }
}

function roof(b: Batch, slot: number, top: number) {
  const tile = rooftops[slot % rooftops.length]
  if (slot % 4 === 2) {
    b.box(0, top + 1.23, 0, 9.89, 0.22, 10.91, tile, 0, 0, 0.245)
    b.box(0, top + 1.15, 0, 9.46, 0.24, 10.66, pearl, 0, 0, 0.245)
    for (let i = 0; i < 4; i++) b.box((i - 1.5) * 2.3, top + 1.22, 0, 0.12, 2.47, 0.12, ink)
    return
  }
  b.box(0, top + 0.1, 0, 9.54, 0.21, 9.44, tile)
  for (const s of [-1, 1]) {
    b.box(0, top + 0.32, s * 4.63, 9.63, 0.48, 0.19, pearl)
    b.box(s * 4.71, top + 0.32, 0, 0.19, 0.48, 9.39, pearl)
  }
  if (slot % 4 === 0) {
    b.box(-0.63, top + 0.81, -1.53, 6.3, 1.25, 3.88, "#e9bea7")
    b.box(-0.63, top + 1.56, -1.53, 6.66, 0.26, 4.12, tile)
    b.box(-0.63, top + 0.9, 0.42, 5.9, 0.76, 0.08, "#326876")
    b.column(1.43, top + 2.4, -1.6, 0.18, 2.3, ink)
    b.box(1.41, top + 3.1, -1.59, 1.7, 0.09, 0.09, ink)
  } else {
    b.box(0, top + 0.47, -0.26, 6.58, 0.55, 4.4, "#6f929a")
    for (let i = 0; i < 3; i++) b.box(2.15 * (i - 1), top + 0.95, -0.28, 1.94, 0.1, 3.96, "#25465b", 0, 0, 0.14)
  }
}

function landmark(b: Batch, slot: number, top: number) {
  if (slot === landmarks[0].slot) {
    for (let i = 0; i < 5; i++) {
      b.box(0, top + 0.15 + i * 0.36, 0, 9.75 - i * 1.3, 0.48, 8 - i, i % 2 ? "#ce73dc" : "#323d76")
    }
    const rows = ["..1...1..", "...1.1...", "..11111..", ".11.1.11.", "111111111", "1.1...1.1", "...1.1..."]
    rows.forEach((row, y) =>
      [...row].forEach((cell, x) => {
        if (cell === "1") b.box((x - 4) * 0.43, top + 4.41 - y * 0.43, 2, 0.45, 0.45, 0.5, "#fcce4e")
      }),
    )
  }
  if (slot === landmarks[1].slot) {
    b.column(0, top + 0.62, 1.4, 4.61, 0.18, "#da7d5a")
    b.shape("taper", 0, top + 1.67, 1.4, 3.3, 1.94, 3.3, pearl, 0, Math.PI)
    b.column(0, top + 2.65, 1.4, 2.9, 0.08, "#603a2a")
    for (let i = 0; i < 9; i++) {
      const angle = Math.PI * (i / 8 - 0.5)
      b.box(
        1.18 + Math.cos(angle) * 0.87,
        top + 1.78 + Math.sin(angle) * 0.7,
        1.4,
        0.4,
        0.39,
        0.41,
        pearl,
        0,
        angle,
      )
    }
  }
  if (slot === landmarks[2].slot) {
    b.shape("post", 0, top + 1.71, 2, 4.82, 0.29, 4.82, "#252034", 0, 0, Math.PI / 2)
    b.shape("post", 0, top + 1.71, 2, 1.91, 0.37, 1.91, "#ff756c", 0, 0, Math.PI / 2)
    b.shape("post", 0, top + 1.71, 2, 0.33, 0.42, 0.33, pearl, 0, 0, Math.PI / 2)
  }
  if (slot === landmarks[3].slot) {
    for (let i = 0; i < 5; i++) {
      b.box((i - 2) * 1.68, top + 0.9, 0, 1.72, 0.16, 9.38, "#81bdbb", 0, 0.71)
      b.box((i - 2) * 1.68 + 0.66, top + 0.86, 0, 0.1, 1.32, 9.38, pearl)
    }
  }
}

function studio(b: Batch, lot: Lot) {
  const { slot, x, z, dir } = lot
  b.place(x, 0, z, dir === 1 ? 0 : Math.PI)
  store(b, slot)
  if (slot >= lots.length) {
    landmark(b, slot, 4.7)
    return
  }
  if (neighbourhoods[Math.floor(slot / plotsPerNeighbourhood)].id !== "creative") return
  const count = [1, 1, 2, 0, 1, 2, 0, 1, 1, 2, 1, 0, 2, 1, 1, 2][slot % 16]
  for (let i = 0; i < count; i++) windowsAt(b, slot, 6.14 + 2.95 * i, i)
  roof(b, slot, count * 2.95 + 4.7)
}

function openStudio(street: Batch, lot: Lot, project: Studio) {
  street.place(lot.x, 0.09, lot.z, lot.dir === 1 ? 0 : Math.PI)
  const b = new Batch()
  const tint = project.color
  b.box(0, -0.1, 0, 12.5, 0.2, 10.62, copper)
  for (let i = 0; i < 24; i++) b.box(i * 0.5 - 5.75, 0, 0, 0.496, 0.025, 10.4, i % 2 ? "#e4b782" : "#ecc18e")
  b.box(0, 2.75, -5.06, 12.5, 5.55, 0.24, pearl)
  b.box(0, 2.75, -4.86, 6.77, 4.1, 0.18, ink)
  b.box(0, 5.5, -5.06, 12.5, 0.22, 0.38, tint)
  for (const s of [-1, 1]) {
    b.box(s * 6.07, 1.65, 0, 0.26, 3.34, 10.4, pearl)
    b.box(s * 6.07, 3.4, 0, 0.32, 0.16, 10.52, tint)
    b.box(s * 6.06, 2.4, 5.1, 0.27, 4.8, 0.27, copper)
    b.box(s * 5.25, 0.23, 5.1, 1.68, 0.44, 0.33, tint)
    for (let j = 0; j < 8; j++)
      b.box(s * (3.56 + 0.29 * j), 2.7, -4.86, 0.17, 5.28, 0.17, j % 2 ? copper : "#dda46d")
    b.column(s * 4.22, 4.25, 4.16, 0.05, 1.16, ink)
    b.shape("taper", s * 4.22, 3.73, 4.16, 0.77, 0.42, 0.77, tint)
    b.shape("glow", s * 4.22, 3.51, 4.16, 0.43, 0.14, 0.43, "#fff4c8")
  }
  b.box(0, 4.97, 5.07, 12.45, 0.21, 0.34, tint)
  b.box(0, 4.83, 5.24, 10.5, 1.43, 0.21, pearl)
  for (let i = 0; i < 19; i++) b.box((i - 9) * 0.65, 5.15, 4.35, 0.58, 0.09, 1.75, i % 2 ? pearl : tint)
  b.box(0, 0.023, 4.6, 2.66, 0.03, 1.1, tint)
  for (const s of [-1, 1]) b.box(0.24 * s, 0.048, 4.6, 0.58, 0.025, 0.105, pearl, -0.51 * s)
  for (const item of project.furniture ?? defaultFurniture) {
    b.place(item.x, 0.02, item.z, (-item.turn * Math.PI) / 2)
    if (item.kind === "rug") b.box(0, 0.018, 0, 4.5, 0.015, 3.7, tint)
    else objects[item.kind](b, tint)
  }
  street.append(b, 0.818)
}

function shopfronts(parent: Group, row: Lot[]) {
  const root = new Group()
  const x = row.reduce((n, l) => n + l.x, 0) / row.length
  const z = row.reduce((n, l) => n + l.z, 0) / row.length
  const radius = Math.max(...row.map(l => Math.hypot(l.x - x, l.z - z))) + 12
  parent.add(root)
  let previous = ""
  let shapes: Shapes | undefined
  return {
    update(position: Vector3, far: number) {
      root.visible = Math.abs(position.x - x) < radius + far && Math.abs(position.z - z) < radius + far
    },
    refresh(occupied: ReadonlyMap<number, Studio>, visiting: number | undefined) {
      const key = JSON.stringify(row.map(({slot}) => {
        if (slot === visiting) return false
        const s = occupied.get(slot)
        return s ? [s.color, s.furniture] : null
      }))
      if (key === previous) return
      previous = key
      root.clear()
      shapes?.dispose()
      shapes = new Shapes()
      const batch = new Batch()
      for (const lot of row) {
        if (lot.slot === visiting) continue
        const project = occupied.get(lot.slot)
        if (project) openStudio(batch, lot, project)
        else studio(batch, lot)
        batch.place(lot.x, 0, lot.z, lot.dir === 1 ? 0 : Math.PI)
        facade(batch, lot.slot)
      }
      batch.finish(shapes, root)
    },
    dispose() {
      root.removeFromParent()
      shapes?.dispose()
    },
  }
}

export function buildStreets(parent: Group, shapes: Shapes, ground: Ground) {
  const permanent = new Batch()
  const rows = neighbourhoods.flatMap((area, i) => {
    const plots = lots.slice(i * plotsPerNeighbourhood, (i + 1) * plotsPerNeighbourhood)
    if (area.id === "creative") {
      for (const lot of plots) ground.cast(lot.x, lot.z, 9.9, 10, 4.8)
    }
    return [1, -1].map(dir => shopfronts(parent, plots.filter(lot => lot.dir === dir)))
  })
  for (const lot of landmarks) {
    ground.cast(lot.x, lot.z, 9.9, 10, 4.8)
    studio(permanent, lot)
  }
  permanent.finish(shapes, parent)
  return {
    update(position: Vector3, radius: number) {
      for (const row of rows) row.update(position, radius)
    },
    refresh(projects: Studio[], visiting: number | undefined) {
      const byLot = new Map(projects.map((s) => [s.slot, s]))
      for (const row of rows) row.refresh(byLot, visiting)
    },
    dispose() {
      for (const row of rows) row.dispose()
    },
  }
}
