import { BoxGeometry, Color, Group, InstancedMesh, Matrix4, MeshLambertMaterial } from "three"
import type { Obstacle } from "../types"
import type { Ground } from "./ground"
import { Batch, type Shapes } from "./shapes"

const aquamarine = "#229090"
const signal = "#e95349"
const gold = "#ffc04d"
const porcelain = "#fff2d7"
const marine = "#224b5a"
const tau = Math.PI * 2
const radius = 9
const cabins = 12

function supports(b: Batch) {
  b.box(0, 0.14, 0, 11, 0.28, 7.5, "#c99870")
  b.box(0, 0.34, 0, 10.6, 0.15, 7.1, porcelain)
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) {
      b.beam([s * 4.43, 0.45, t * 2.89], [0, 11, t * 1.93], 0.55, 0.5, aquamarine)
      b.box(s * 4.43, 0.69, t * 2.89, 1.11, 0.63, 1.11, marine)
    }
    b.shape("post", 0, 11, 1.97 * s, 2.35, 0.5, 2.35, signal, 0, 0, Math.PI / 2)
    b.shape("post", 0, 11, 2.26 * s, 1.72, 0.18, 1.72, gold, 0, 0, Math.PI / 2)
    b.shape("post", 0, 11, 2.41 * s, 0.91, 0.21, 0.91, porcelain, 0, 0, Math.PI / 2)
  }
  b.shape("post", 0, 11, 0, 0.87, 4.3, 0.87, marine, 0, 0, Math.PI / 2)
}

function frame(b: Batch) {
  for (let i = 0; i < 48; i++) {
    const a = i * tau / 48, next = (i + 1) * tau / 48
    const x = Math.cos(a), y = Math.sin(a)
    const u = Math.cos(next), v = Math.sin(next)
    for (const s of [-1, 1]) {
      const z = s * 0.48
      b.beam([x * radius, y * radius, z], [u * radius, v * radius, z], 0.21, 0.21, signal)
      b.beam([x * 8.17, y * 8.17, z], [u * 8.17, v * 8.17, z], 0.11, 0.11, porcelain)
      const r = i % 2 ? 8.17 : radius, q = i % 2 ? radius : 8.17
      b.beam([x * r, y * r, z], [u * q, v * q, z], 0.09, 0.09, gold)
    }
    b.shape("glow", x * radius, y * radius, 0, 0.23, 0.23, 1.23, i % 4 ? "#ffe792" : "#ff9a7d")
    if (i % 4 === 0) {
      b.beam([0, 0, 0], [x * radius, y * radius, 0], 0.15, 0.15, porcelain)
    }
  }
}

function gondolas(root: Group) {
  const colors = [signal, aquamarine, gold, "#7873ba"]
  const parts: [number, number, number, string | null][] = [
    [-1.68, 1.55, 0.18, marine],
    [-1.39, 1.79, 0.56, null],
    [-0.93, 1.62, 0.52, "#436477"],
    [-0.59, 1.88, 0.19, porcelain],
    [-0.47, 1.79, 0.16, null],
    [-0.17, 0.09, 0.55, marine],
  ]
  const mesh = new InstancedMesh(new BoxGeometry(), new MeshLambertMaterial(), cabins * parts.length)
  for (let i = 0; i < cabins; i++) {
    for (let j = 0; j < parts.length; j++) {
      mesh.setColorAt(i * parts.length + j, new Color(parts[j][3] ?? colors[i % colors.length]))
    }
  }
  const matrix = new Matrix4()
  root.add(mesh)
  return {
    update(angle: number) {
      for (let i = 0; i < cabins; i++) {
        const a = angle + i * tau / cabins
        const x = Math.cos(a) * radius, y = Math.sin(a) * radius + 11
        for (let j = 0; j < parts.length; j++) {
          const [dy, width, height] = parts[j]
          matrix.makeScale(width, height, width).setPosition(x, y + dy, 0)
          mesh.setMatrixAt(i * parts.length + j, matrix)
        }
      }
      mesh.instanceMatrix.needsUpdate = true
    },
    dispose() {
      mesh.dispose()
      mesh.geometry.dispose()
      mesh.material.dispose()
    },
  }
}

export function fairground(parent: Group, shapes: Shapes, ground: Ground, obstacles: Obstacle[]) {
  const root = new Group()
  root.position.set(30, 0, -61)
  parent.add(root)
  const base = new Batch()
  supports(base)
  base.finish(shapes, root)
  const wheel = new Group()
  wheel.position.y = 11
  const rim = new Batch()
  frame(rim)
  rim.finish(shapes, wheel)
  root.add(wheel)
  const chairs = gondolas(root)
  const update = (seconds: number) => {
    const angle = seconds * 0.12
    wheel.rotation.z = angle
    chairs.update(angle)
  }
  update(0)
  ground.cast(30, -61, 10.8, 7.3, 1.3)
  ground.cast(30, -61, 0.33, 2.21, 12.5)
  ground.shade(36.02, -66.42, 9, 4.75)
  obstacles.push({ x: 30, z: -61, w: 10.7, d: 7.22 })
  return { update, dispose: chairs.dispose }
}
