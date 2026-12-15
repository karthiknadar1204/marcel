import {
  BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshLambertMaterial,
} from "three"
import type { Obstacle } from "../../types"
import type { Ground } from "../ground"
import { Batch, type Shapes } from "../shapes"
import type { Wayfinding } from "./signs"

type Point = [number, number, number]
const white = "#fff8e8"
const red = "#ef633c"
const teal = "#108080"
const glass = "#183c56"
const steel = "#90a5aa"
const gold = "#ffc355"
const black = "#283546"
const axis = Math.PI / 2

function airframe() {
  const positions: number[] = []
  const colors: number[] = []
  function panel(a: Point, b: Point, c: Point, d: Point, color: string) {
    const { r, g, b: blue } = new Color(color)
    positions.push(...a, ...b, ...c, ...a, ...c, ...d)
    for (let i = 0; i < 6; i++) colors.push(r, g, blue)
  }
  const stations = [
    [-11.64, 3.17, 0.15], [-9.11, 3.11, 0.52], [-6.56, 2.72, 1.13], [-5.22, 2.66, 1.38],
    [6.83, 2.66, 1.38], [7.95, 2.59, 1.31], [8.94, 2.44, 1.11], [9.77, 2.29, 0.71], [10.2, 2.24, 0.12],
  ]
  function ring(i: number, k: number): Point {
    const [z, y, r] = stations[i]
    const angle = k * Math.PI / 8
    return [Math.sin(angle) * r, y + Math.cos(angle) * r, z]
  }
  for (let i = 1; i < stations.length; i++) {
    for (let k = 0; k < 16; k++) {
      const color = i < 3 ? teal : k === 5 || k === 10 ? red : k > 5 && k < 10 ? "#cbdce0" : white
      panel(ring(i - 1, k), ring(i - 1, k + 1), ring(i, k + 1), ring(i, k), color)
    }
  }
  for (const side of [-1, 1]) {
    const tip = side * 11.65
    panel([0, 2, 2.1], [0, 2, -2.41], [tip, 2.74, -4.5], [tip, 2.74, -3.11], white)
    panel([0, 1.64, 2.1], [0, 1.64, -2.41], [tip, 2.59, -4.5], [tip, 2.59, -3.11], steel)
    panel([0, 1.64, 2.1], [0, 2, 2.1], [tip, 2.74, -3.11], [tip, 2.59, -3.11], "#bac9ce")
    panel([0, 1.64, -2.41], [0, 2, -2.41], [tip, 2.74, -4.5], [tip, 2.59, -4.5], teal)
    panel([tip, 2.59, -4.5], [tip, 2.59, -3.11], [tip * 1.03, 3.91, -4], [tip * 1.03, 3.91, -4.6], red)
    panel([0, 3.01, -7.44], [0, 3.01, -10.2], [side * 4.43, 3.54, -11], [side * 4.43, 3.54, -9.93], teal)
    const corner = (station: number, k: number): Point => {
      const [x, y, z] = ring(station, k * side)
      return [x * 1.018, y + 0.016, z + 0.015]
    }
    for (let i = 5; i <= 6; i++) {
      const stop = i === 5 ? 3.15 : 2.7
      for (const [lo, hi] of [[1.39, 2], [2, stop]]) {
        panel(corner(i, lo), corner(i, hi), corner(i + 1, hi), corner(i + 1, lo), glass)
      }
    }
    const x = 0.124 * side
    panel([x, 3.15, -5.66], [x, 3.15, -10.48], [x, 7.36, -11.39], [x, 7.36, -9.43], teal)
    if (side < 0) continue
    panel([x, 7.36, -9.43], [x, 7.36, -11.39], [-x, 7.36, -11.39], [-x, 7.36, -9.43], red)
    panel([x, 3.15, -5.66], [-x, 3.15, -5.66], [-x, 7.36, -9.43], [x, 7.36, -9.43], white)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3))
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  return geometry
}

function jet(parent: Group, shapes: Shapes, shell: Mesh, x: number, z: number, yaw: number, scale: number) {
  const model = new Group()
  model.position.set(x, 0, z)
  model.rotation.y = yaw
  model.scale.setScalar(scale)
  model.add(shell)
  const b = new Batch()
  b.shape("rock", 0, 2.24, 10.18, 0.33, 0.3, 0.26, white)
  b.shape("rock", 0, 3.17, -11.6, 0.43, 0.39, 0.54, glass)
  b.shape("post", 0, 5.91, -9.49, 1.78, 0.29, 1.78, white, 0, axis)
  b.shape("post", 0, 5.91, -9.49, 1.31, 0.32, 1.31, gold, 0, axis)
  for (const side of [-1, 1]) {
    for (let k = 0; k < 14; k++) {
      const at = k * 0.69 - 3.93
      b.box(side * 1.351, 2.89, at, 0.093, 0.39, 0.34, glass)
    }
    for (const door of [-5.02, 6.06]) {
      b.box(side * 1.31, 2.57, door, 0.16, 1.24, 0.73, steel)
      b.box(side * 1.32, 2.57, door, 0.173, 1.17, 0.65, white)
      b.box(side * 1.42, 2.83, door, 0.034, 0.3, 0.26, glass)
    }
    const engine = side * 4.55
    b.box(engine, 1.84, 0.19, 0.35, 0.82, 1.62, steel)
    for (const [cz, length, radius, color] of [
      [-0.16, 2.65, 1.29, teal], [-1.64, 0.41, 1.02, glass], [1.26, 0.24, 1.35, white],
      [1.4, 0.15, 1.11, black], [1.49, 0.13, 0.42, steel],
    ] as const) b.shape("post", engine, 1.32, cz, radius, length, radius, color, 0, 0, axis)
    b.shape("glow", 11.92 * side, 3.88, -4.29, 0.14, 0.16, 0.42, side > 0 ? "#ff492f" : "#67ff8c")
  }
  for (const i of [-1, 0, 1]) {
    const x = i * 1.84, z = i ? -1.14 : 6.76
    b.beam([x, 0.33, z], [x * 0.67, 1.88, z], 0.21, 0.21, steel)
    for (const side of [-1, 1]) {
      const wheel = x + side * 0.21
      b.shape("post", wheel, 0.38, z, 0.76, 0.33, 0.76, black, 0, axis)
      b.shape("post", wheel, 0.38, z, 0.4, 0.35, 0.4, steel, 0, axis)
    }
  }
  b.finish(shapes, model)
  parent.add(model)
}

function hangar(b: Batch, signs: Wayfinding) {
  b.box(124, 3.3, -73, 14, 6.6, 19, "#c7dadc")
  b.box(124, 0.4, -73, 14.22, 0.8, 19.2, teal)
  b.box(131, 2.67, -73, 0.28, 5.34, 15.94, glass)
  for (let i = 0; i < 9; i++) {
    b.box(131.19, 0.28 + i * 0.54, -73, 0.18, 0.5, 15.44, i === 5 ? "#488b9d" : steel)
  }
  for (const side of [-1, 1]) {
    b.box(124, 7.07, -73 + 4.96 * side, 15.35, 0.34, 10.22, white, 0, 0, side * 0.143)
    for (let i = 0; i < 6; i++) b.box(117.48 + i * 2.61, 3.27, -73 + side * 9.57, 0.23, 6.49, 0.24, teal)
  }
  signs.board(b, 131.34, 5.84, -73, axis, 7, 1.2, "Hangar 02", teal)
}

function carts(b: Batch, x: number, z: number) {
  for (let i = 0; i < 3; i++) {
    const cx = x + i * 2.85
    b.box(cx, 0.41, z, 2.25, 0.25, 1.14, teal)
    b.box(cx, 0.83, z, 2.07, 0.88, 1.01, i ? steel : gold)
    b.box(cx, 1.01, z, 1.78, 0.29, 1.06, glass)
    b.box(cx, 1.28, z, 2.21, 0.14, 1.18, white)
    if (i) b.box(cx - 1.42, 0.36, z, 0.77, 0.12, 0.18, glass)
    for (const side of [-1, 1]) b.shape("post", cx + 0.72 * side, 0.24, z, 0.46, 1.27, 0.46, black, 0, 0, axis)
  }
}

export function apron(parent: Group, shapes: Shapes, signs: Wayfinding, ground: Ground, obstacles: Obstacle[]) {
  const geometry = airframe()
  const paint = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide })
  jet(parent, shapes, new Mesh(geometry, paint), 141, -16, 0, 1)
  jet(parent, shapes, new Mesh(geometry, paint), 145, -73, axis, 0.78)
  const b = new Batch()
  hangar(b, signs)
  carts(b, 125, -8)
  ground.cast(124, -73, 14, 19, 6.6)
  ground.cast(127.85, -8, 7.8, 1.13, 1.28)
  ground.shade(142.55, -17.65, 1.86, 10.98)
  ground.shade(142.2, -18.9, 11.37, 2.36)
  ground.shade(146, -74.3, 8.75, 1.57)
  ground.shade(145.6, -74.2, 1.87, 8.95)
  obstacles.push(
    { x: 124, z: -73, w: 14.5, d: 19.2 },
    { x: 127.85, z: -8, w: 7.9, d: 1.2 },
    { x: 141, z: -16.6, w: 4.2, d: 21.2 },
    { x: 141, z: -16.7, w: 15.6, d: 5.19 },
    { x: 145, z: -73, w: 16.71, d: 3.14 },
    { x: 144, z: -73, w: 5.1, d: 17.8 },
  )
  b.finish(shapes, parent)
  return {
    dispose() {
      geometry.dispose()
      paint.dispose()
    },
  }
}
