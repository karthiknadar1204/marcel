import {
  CanvasTexture, Color, Float32BufferAttribute, Group, Mesh, MeshLambertMaterial,
  PlaneGeometry, RepeatWrapping, SRGBColorSpace,
} from "three"
import { regions } from "../region"
import type { Obstacle } from "../types"
import type { Ground } from "./ground"
import { tide } from "./tide"
import { Batch, randomSequence, type Shapes } from "./shapes"

const white = "#fff8e8"
const teal = "#2b878d"
const teak = "#bf7956"
const iron = "#355568"
const brass = "#dc9c49"
const coral = "#e7694c"
const tau = Math.PI * 2

function waterSurface(root: Group) {
  const random = randomSequence(825)
  const tile = document.createElement("canvas")
  tile.width = tile.height = 512
  const context = tile.getContext("2d", { alpha: false })
  if (!context) throw new Error("Unable to draw the ocean")
  context.fillStyle = "white"
  context.fillRect(0, 0, 512, 512)
  for (let i = 0; i < 380; i++) {
    const length = 12 + random() * 39
    const x = random() * 512, y = random() * 512
    context.fillStyle = i % 4 === 0 ? "#76ddf344" : "#9bcdea25"
    for (const offset of [0, -512]) {
      context.beginPath()
      context.moveTo(x + offset, y)
      context.lineTo(x + length + offset, y + 0.4)
      context.lineTo(x + length * 0.3 + offset, y + 1 + random() * 3)
      context.fill()
    }
  }
  const map = new CanvasTexture(tile)
  map.colorSpace = SRGBColorSpace
  map.wrapS = map.wrapT = RepeatWrapping
  map.repeat.set(56, 56)

  const sheet = new PlaneGeometry(1040, 1040, 104, 104)
  const verts = sheet.getAttribute("position")
  const uv = sheet.getAttribute("uv")
  const colors = new Float32BufferAttribute(new Float32Array(verts.count * 3), 3)
  const deep = new Color("#39859d")
  const color = new Color()
  for (let i = 0; i < verts.count; i++) {
    const x = verts.getX(i), y = verts.getY(i), z = Math.abs(y)
    const worldX = Math.abs(x) === 520 ? Math.sign(x) * 784 : x
    const worldY = z === 520 ? Math.sign(y) * 784 : y
    verts.setXY(i, worldX, worldY)
    uv.setXY(i, worldX / 1568 + 0.5, worldY / 1568 + 0.5)
    const port = Math.max(Math.abs(x), z) - 70
    const airport = Math.max(Math.abs(x - 168) - 54, z - 91)
    let distance = Math.min(port, airport)
    for (const area of regions) {
      const dx = Math.abs(x - area.x) - area.w / 2
      const dz = Math.abs(verts.getY(i) + area.z) - area.d / 2
      distance = Math.min(distance, Math.max(dx, dz))
    }
    const t = Math.min(1, Math.max(0, distance / 34))
    color.set("#8bd5c9").lerp(deep, t).multiplyScalar(0.975 + random() * 0.05)
    colors.setXYZ(i, color.r, color.g, color.b)
  }
  sheet.setAttribute("color", colors)
  const sea = new Mesh(sheet, new MeshLambertMaterial({ vertexColors: true, map }))
  sea.rotation.x = -Math.PI / 2
  sea.position.y = -0.28
  root.add(sea)
  return {
    update(time: number) {
      map.offset.set(0.007 * time, 0.016 * time + 0.016 * Math.sin(1.2 * time))
    },
    dispose() {
      map.dispose()
      sheet.dispose()
      sea.material.dispose()
    },
  }
}

function quay(b: Batch, ground: Ground, obstacles: Obstacle[]) {
  b.box(0, -0.39, 0, 139.96, 0.76, 139.96, "#a67b69")
  for (const side of [-1, 1]) {
    b.box(0, -0.06, 70 * side, 140, 0.11, 0.2, teak)
    b.box(70 * side, -0.06, 0, 0.2, 0.11, 140, teak)
    for (let i = -68; i <= 68; i += 4) {
      const harbor = Math.abs(i) < 8 && side > 0
      if ((i % 8 === 0 || harbor) && i !== side * 32) {
        b.column(70.19 * side, -0.12, i, 0.43, 0.91, "#875241")
        b.column(70.19 * side, 0.38, i, 0.51, 0.12, white)
      }
      if (side > 0 ? i > 17 && i < 64 : Math.abs(i) < 8) continue
      b.column(i, -0.11, 70.19 * side, 0.43, 0.92, "#88543d")
      b.column(i, 0.38, 70.19 * side, 0.5, 0.12, white)
    }
    for (let k = 0; k < 3; k++) {
      b.column(4.54 * side, 0.48, 65.6 + 2.14 * k, 0.26, 1.06, iron)
      b.column(4.54 * side, 1.06, 65.6 + 2.14 * k, 0.39, 0.14, brass)
      obstacles.push({ x: 4.54 * side, z: 65.6 + 2.14 * k, w: 0.3, d: 0.3 })
    }
    b.box(4.54 * side, 0.79, 67.72, 0.095, 0.12, 4.26, white)
    b.box(4.54 * side, 0.49, 67.72, 0.095, 0.12, 4.26, white)
    b.box(4.57 * side, 2.13, 64.27, 0.39, 4.22, 0.39, teak)
    b.box(4.57 * side, 0.63, 64.27, 0.48, 1.29, 0.47, iron)
    b.box(4.57 * side, 3.84, 64.27, 0.54, 0.66, 0.54, white)
    b.shape("glow", 4.57 * side, 4.56, 64.27, 0.46, 0.47, 0.46, "#ffdd89")
    b.box(4.57 * side, 4.84, 64.27, 0.59, 0.08, 0.59, iron)
    ground.cast(4.57 * side, 64.27, 0.45, 0.45, 4.86)
    obstacles.push({ x: 4.57 * side, z: 64.27, w: 0.46, d: 0.46 })
  }
  b.box(0, 3.85, 64.27, 10.17, 0.36, 0.55, iron)
  for (let i = 0; i < 9; i++) b.box(i - 4, 3.87, 64.27, 0.42, 0.39, 0.58, white)
}

function beacon(b: Batch, ground: Ground, obstacles: Obstacle[]) {
  b.place(-65, 0, -64, 0)
  b.column(0, 0.18, 0, 7.36, 0.34, "#d0b38d")
  b.column(0, 0.47, 0, 6.28, 0.24, "#ffe2ae")
  for (let i = 0; i < 6; i++) b.column(0, 1.52 + 2.29 * i, 0, 5.38 - 0.46 * i, 2.33, i % 2 ? coral : white)
  b.box(0, 1.56, 2.62, 1.48, 2.29, 0.18, iron)
  b.box(0.34, 1.45, 2.76, 0.15, 0.15, 0.15, brass)
  for (let i = 0; i < 4; i++) {
    const r = (4.92 - 0.46 * i) / 2
    b.box(0, 3.78 + 2.29 * i, 0, 0.54, 1.11, 2 * r + 0.1, iron)
    b.box(0, 3.78 + 2.29 * i, 0, 2 * r + 0.1, 1.11, 0.54, iron)
  }
  b.column(0, 14.09, 0, 4.51, 0.24, iron)
  b.shape("glow", 0, 15.37, 0, 2.13, 2.33, 2.13, "#ffe5a0")
  for (let i = 0; i < 8; i++) {
    const a = i * tau / 8
    b.column(1.43 * Math.sin(a), 15.31, 1.43 * Math.cos(a), 0.15, 2.51, iron)
  }
  b.column(0, 16.59, 0, 3.9, 0.17, iron)
  b.shape("cone", 0, 17.39, 0, 3.9, 1.53, 3.9, coral)
  b.column(0, 18.76, 0, 0.14, 1.72, brass)
  b.box(0.86, 19.22, 0, 1.73, 0.66, 0.09, "#2f89a8")
  obstacles.push({ x: -65, z: -64, w: 5.5, d: 5.5 })
  ground.cast(-65, -64, 5, 5, 17.5)
}

function horizon(b: Batch) {
  const random = randomSequence(793)
  for (let side = 0; side < 4; side++) {
    b.place(0, 0, 0, side * Math.PI / 2)
    for (let i = -12; i <= 12; i++) {
      const x = 48 * i + random() * 21
      const z = 576 + random() * 36
      const h = 23 + 68 * random()
      b.shape("rock", x, -3, z, 106, h, 84, i % 2 ? "#6187a4" : "#719aab", 0.52)
      b.shape("rock", x - 11, 0, z - 15, 74, h * 0.52, 56, i % 2 ? "#4c8984" : "#699e7b", i)
    }
  }
}

function yachts(b: Batch) {
  for (let i = 0; i < 22; i++) {
    const a = i * tau / 22
    const distance = 536 / Math.max(Math.abs(Math.sin(a)), Math.abs(Math.cos(a)))
    b.place(distance * Math.sin(a), 0, distance * Math.cos(a), a + Math.PI / 3)
    b.box(0, 0.21, 0, 6.2, 0.94, 2.46, white)
    b.box(0, 0.009, 0, 6.22, 0.31, 2.48, teal)
    b.column(0, 4.35, 0, 0.12, 7.95, white)
    b.shape("cone", -1.12, 4.35, 0, 3, 6.74, 0.18, i % 3 ? white : coral, 0, -0.25)
    b.shape("cone", 1.33, 3.75, 0, 3, 5.49, 0.19, i % 3 ? "#fbbc5c" : white, 0, 0.34)
  }
}

export function harbor(root: Group, port: Group, shapes: Shapes, ground: Ground, obstacles: Obstacle[]) {
  const sea = waterSurface(root)
  const waves = tide(root)
  const pier = new Batch()
  quay(pier, ground, obstacles)
  beacon(pier, ground, obstacles)
  pier.finish(shapes, port)
  const hills = new Batch()
  horizon(hills)
  hills.finish(shapes, root)
  const fleet = new Group()
  const sailboats = new Batch()
  yachts(sailboats)
  sailboats.place(0, 0, 0, 0)
  function buoy(x: number, z: number) {
    sailboats.shape("taper", x, 0.08, z, 0.77, 0.64, 0.77, coral)
    sailboats.column(x, 0.53, z, 0.22, 0.32, white)
    sailboats.shape("glow", x, 0.76, z, 0.2, 0.23, 0.2, "#ffc859")
  }
  for (const side of [-1, 1]) {
    for (let x = -515; x < 520; x += 32) buoy(x, side * 520)
    for (let z = -494; z < 510; z += 32) buoy(side * 520, z)
  }
  sailboats.finish(shapes, fleet)
  root.add(fleet)
  return {
    update(time: number) {
      sea.update(time)
      waves.update(time)
      fleet.position.y = 0.12 * Math.sin(time * 1.4)
    },
    dispose() {
      sea.dispose()
      waves.dispose()
    },
  }
}
