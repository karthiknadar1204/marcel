import { DirectionalLight, Group, HemisphereLight } from "three"
import { frame } from "../city/pavilion"
import { Batch, Shapes } from "../city/shapes"
import { lots } from "../layout"
import { blue, ink, linen, oak, sage, walnut } from "./materials"

function garden(b: Batch, color: string) {
  b.box(0, 2.77, 0.065, 7.64, 2.4, 0.125, oak)
  b.box(0, 2.77, 0.135, 7.41, 2.15, 0.071, "#2a5849")
  for (let i = 0; i < 12; i++) {
    for (let j = 0; j < 4; j++) {
      const x = (i - 5.5) * 0.58
      const y = 2.77 + (j - 1.5) * 0.49
      const angle = i * 3.75 + j * 0.79
      const leaf = [blue, sage, "#447a4e", "#9bb954"][Math.abs((i + j * 3) % 4)]
      b.shape("leaf", x, y, 0.28, 0.83, 1.02, 0.51, leaf, 0, angle)
      if ((i + j) % 3 === 0) b.shape("rock", x, y, 0.43, 0.29, 0.3, 0.16, j % 2 ? color : "#f6c085")
    }
  }
  b.box(0, 1.56, 0.14, 7.73, 0.17, 0.62, walnut)
}

function clock(root: Group, shapes: Shapes) {
  const body = new Group()
  body.position.set(-4.48, 2.36, -4.85)
  const b = new Batch()
  b.shape("post", 0, 0, 0, 1.55, 0.18, 1.55, ink, 0, 0, Math.PI / 2)
  b.shape("post", 0, 0, 0.081, 1.39, 0.071, 1.39, linen, 0, 0, Math.PI / 2)
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6
    b.box(Math.sin(a) * 0.58, Math.cos(a) * 0.58, 0.135, 0.039, 0.116, 0.027, ink, 0, -a)
  }
  b.finish(shapes, body)
  function hand(length: number, width: number, z: number, color: string) {
    const pivot = new Group()
    b.box(0, length * 0.31, z, width, length, 0.031, color)
    b.finish(shapes, pivot)
    body.add(pivot)
    return pivot
  }
  const hours = hand(0.42, 0.08, 0.161, ink)
  const minutes = hand(0.61, 0.065, 0.192, ink)
  const seconds = hand(0.77, 0.031, 0.223, "#e34e42")
  root.add(body)
  function sync() {
    const now = new Date()
    seconds.rotation.z = -Math.PI * now.getSeconds() / 30
    minutes.rotation.z = -Math.PI * now.getMinutes() / 30
    hours.rotation.z = -Math.PI * (now.getHours() + now.getMinutes() / 60) / 6
  }
  sync()
  return sync
}

export function room(root: Group, slot: number, color: string) {
  const sun = new DirectionalLight("#ffedd5", 1.61)
  sun.position.set(-5, 8, 5)
  root.add(sun, new HemisphereLight("#fff9ef", "#eecdbb", 2.17))
  const shapes = new Shapes()
  const b = new Batch()
  frame(b, slot % lots.length, color, true)
  b.box(0, 0.023, 4.74, 2.85, 0.02, 0.9, color)
  for (const side of [-1, 1]) b.box(0.22 * side, 0.042, 4.74, 0.54, 0.015, 0.095, linen, 0.52 * side)
  const plants = new Batch()
  garden(plants, color)
  b.place(5.94, 1.21, -3.17, -Math.PI / 2)
  b.append(plants, 0.37)
  b.finish(shapes, root)
  const sync = clock(root, shapes)
  return {
    update(time: number, dt: number) {
      if (Math.floor(time) !== Math.floor(time - dt)) sync()
    },
    dispose() { shapes.dispose() },
  }
}
