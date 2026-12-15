import { DirectionalLight, Group, HemisphereLight } from "three"
import { Batch, Shapes } from "../city/shapes"
import { blend, blue, brass, ink, linen, oak, sage, walnut } from "./materials"

function frame(b: Batch, color: string) {
  const wall = blend(color, "#fff0d7", 0.89)
  b.box(0, -0.22, 0, 12.49, 0.43, 10.43, walnut)
  b.box(0, -0.41, 0, 12.28, 0.29, 10.22, "#593b36")
  b.box(0, 2.42, -5.11, 12.46, 4.84, 0.22, wall)
  b.box(0, 4.88, -5.11, 12.58, 0.13, 0.31, oak)
  b.box(0, 0.104, -4.952, 12, 0.21, 0.09, walnut)
  b.box(0, -0.04, 5.081, 12.45, 0.115, 0.169, "#ebc08b")
  b.box(0, 0.049, 5.061, 2.33, 0.084, 0.23, brass)
  for (const s of [-1, 1]) {
    b.box(6.11 * s, 2.42, 0, 0.22, 4.84, 10.1, wall)
    b.box(6.11 * s, 4.88, 0, 0.31, 0.13, 10.17, oak)
    b.box(5.95 * s, 0.104, 0, 0.083, 0.21, 10, walnut)
    b.box(6.1 * s, 2.42, 5.04, 0.32, 4.85, 0.16, "#c78c65")
    b.box(5.98 * s, 2.42, -4.97, 0.21, 4.82, 0.16, walnut)
    b.box(1.28 * s, 0.08, 5.044, 0.18, 0.16, 0.25, walnut)
  }
  for (let i = -16; i <= 16; i++) b.box(i * 0.195, 2.5, -4.925, 0.143, 4.63, 0.134, i % 2 ? oak : "#bb8059")
  b.box(0, 2.48, -4.777, 5.72, 3.32, 0.18, ink)
  b.box(0, 0.663, -4.907, 3.12, 0.088, 0.181, ink)
  b.shape("glow", 0, 0.66, -4.813, 2.8, 0.034, 0.023, "#ffda8a")
}

function windowView(b: Batch, width: number) {
  const half = width / 2
  b.box(0, 2.69, 0.03, width, 3.21, 0.046, ink)
  b.shape("glow", 0, 2.73, 0.06, width - 0.11, 3, 0.04, "#a4dbed")
  b.shape("glow", 0, 1.79, 0.09, width - 0.11, 1.31, 0.027, "#53b5c0")
  b.shape("post", 0.23 * width, 3.58, 0.1, 0.54, 0.06, 0.54, "#fff4ae", 0, 0, Math.PI / 2)
  for (let i = 0; i < Math.floor(width / 0.76); i++) {
    const x = -half + 0.54 + i * 0.76
    const height = 0.56 + 0.36 * Math.cos(i * 3.37)
    b.shape("cone", x, 2.42 + height / 2, 0.1, 1, height, 0.05, i % 2 ? "#6396aa" : "#78ab9c")
    b.shape("glow", x, 1.42 + i % 3 * 0.28, 0.13, 0.57, 0.046, 0.017, "#beefeb")
  }
  const x = width > 5 ? -0.96 : -0.45
  b.box(x, 2.14, 0.145, 0.49, 0.13, 0.022, walnut)
  b.shape("cone", x + 0.03, 2.49, 0.174, 0.4, 0.55, 0.03, linen, 0, 0.27)
  for (const side of [-1, 1]) {
    b.box(0, 2.69 + side * 1.56, 0.136, width + 0.13, 0.13, 0.21, oak)
    b.box(side * (half - 0.029), 2.69, 0.143, 0.18, 3.21, 0.24, oak)
  }
  const n = Math.round(width / 1.23)
  for (let i = 1; i < n; i++) b.box(-half + i * width / n, 2.69, 0.205, 0.074, 3.1, 0.071, ink)
  b.box(0, 3.58, 0.19, width, 0.071, 0.086, ink)
  b.box(0, 1.11, 0.153, width + 0.2, 0.182, 0.45, "#d5a573")
}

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

function pendants(b: Batch) {
  for (const x of [-4.94, 4.94]) {
    b.box(x, 4.62, -2.98, 0.14, 0.14, 1.39, walnut)
    for (let i = 0; i < 3; i++) {
      const z = i * 0.5 - 3.48
      const h = 0.58 + i * 0.29
      b.column(x, 4.62 - h / 2, z, 0.029, h, ink)
      b.shape("taper", x, 4.59 - h, z, 0.4, 0.23, 0.4, brass)
      b.shape("glow", x, 4.4 - h, z, 0.21, 0.21, 0.21, "#ffeda8")
    }
    b.box(x + Math.sign(x) * 0.44, 4.62, -3.48, 1.11, 0.14, 0.14, walnut)
  }
}

function clock(root: Group, shapes: Shapes) {
  const body = new Group()
  body.position.set(4.49, 3.52, -4.806)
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

export function room(root: Group, color: string) {
  const sun = new DirectionalLight("#ffedd5", 1.61)
  sun.position.set(-5, 8, 5)
  root.add(sun, new HemisphereLight("#fff9ef", "#eecdbb", 2.17))
  const shapes = new Shapes()
  const b = new Batch()
  frame(b, color)
  pendants(b)
  b.place(-4.54, 0, -5, 0)
  windowView(b, 2.37)
  b.place(-6, 0, 0, Math.PI / 2)
  windowView(b, 7.45)
  b.place(6, 0, 0, -Math.PI / 2)
  garden(b, color)
  b.finish(shapes, root)
  const sync = clock(root, shapes)
  return {
    update(time: number, dt: number) {
      if (Math.floor(time) !== Math.floor(time - dt)) sync()
    },
    dispose() { shapes.dispose() },
  }
}
