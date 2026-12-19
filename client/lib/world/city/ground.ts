import { CanvasTexture, Group, Mesh, MeshLambertMaterial, PlaneGeometry, SRGBColorSpace } from "three"
import { randomSequence } from "./shapes"

const paving = "#ece8df"
const cycleLane = "#99b9b7"
const road = "#8f9b9f"
const curb = "#fffaf2"
const grass = "#bed4ae"
const dock = "#d7b58e"
const tau = Math.PI * 2

function disc(ctx: CanvasRenderingContext2D, radius: number, color: string) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(0, 0, radius, 0, tau)
  ctx.fill()
}

function plaza(ctx: CanvasRenderingContext2D) {
  ctx.save()
  ctx.fillStyle = "#a7c6c1"
  for (const side of [-1, 1]) {
    ctx.fillRect(-49.5, side * 11.3, 99, 0.33)
    ctx.fillRect(-49.5, side * 11.3 + 0.5, 99, 0.1)
  }
  disc(ctx, 11.8, "#9dc2bb")
  disc(ctx, 11.5, "#fffdf8")
  disc(ctx, 11.24, "#d7bb99")
  disc(ctx, 11.05, "#efe6d7")
  for (let i = 0; i < 24; i++) {
    ctx.rotate(tau / 24)
    ctx.beginPath()
    ctx.arc(0, 0, 10.92, -tau / 48, tau / 48)
    ctx.lineTo(6.2, 0)
    ctx.fillStyle = i % 2 ? "#f8f3e9" : "#f3ecdf"
    ctx.fill()
    ctx.fillStyle = "#ddc9b2"
    ctx.fillRect(6, -0.032, 4.29, 0.064)
    ctx.fillStyle = "#fffdfb"
    ctx.fillRect(6, 0.032, 4.29, 0.032)
    ctx.save()
    ctx.translate(10.5, 0)
    ctx.rotate(Math.PI / 4)
    ctx.fillStyle = "#b89874"
    ctx.fillRect(-0.145, -0.145, 0.29, 0.29)
    ctx.fillStyle = "#ffe9ba"
    ctx.fillRect(-0.084, -0.084, 0.168, 0.168)
    ctx.restore()
  }
  for (let i = 1; i < 6; i++) {
    ctx.beginPath()
    ctx.arc(0, 0, 6.1 + i * 0.81, 0, tau)
    ctx.strokeStyle = "#85603f2c"
    ctx.lineWidth = 0.026
    ctx.stroke()
  }
  disc(ctx, 6.1, "#96bdb8")
  disc(ctx, 5.96, "#fff9ec")
  disc(ctx, 5.7, "#bed7cc")
  disc(ctx, 5.42, "#f6eddf")
  disc(ctx, 3.85, "#d5bda2")
  disc(ctx, 3.72, "#e8d2b5")
  ctx.restore()
}

export function boulevard(ctx: CanvasRenderingContext2D, from: number, length: number, width: number) {
  const edge = width / 2
  ctx.fillStyle = road
  ctx.fillRect(-edge, from, width, length)
  for (const side of [-1, 1]) {
    ctx.fillStyle = cycleLane
    ctx.fillRect(side * (edge - 0.45) - 0.38, from, 0.76, length)
    ctx.fillStyle = "#fff7e5"
    ctx.fillRect(side * (edge - 0.9) - 0.05, from, 0.1, length)
    ctx.fillStyle = curb
    for (let i = from; i < from + length; i += 2) {
      ctx.fillRect(side * edge - 0.095, i, 0.19, 1.92)
    }
  }
  ctx.fillStyle = "#f3d8a2"
  for (let i = from + 1; i < from + length - 1; i += 4.3) ctx.fillRect(-0.08, i, 0.16, 2.25)
}

function junction(ctx: CanvasRenderingContext2D, x: number, z: number) {
  ctx.save()
  ctx.translate(x, z)
  ctx.fillStyle = road
  ctx.fillRect(-4.28, -4.28, 8.56, 8.56)
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2)
    ctx.fillStyle = road
    ctx.fillRect(-3, 4, 6, 2.5)
    ctx.fillStyle = "#efece0"
    for (let k = 0; k < 9; k++) ctx.fillRect(-2.9 + 0.67 * k, 4.4, 0.43, 1.7)
    ctx.fillRect(0.2, 6.37, 2.75, 0.15)
  }
  ctx.restore()
}

function island(ctx: CanvasRenderingContext2D) {
  const random = randomSequence(113)
  ctx.fillStyle = paving
  ctx.fillRect(-70, -70, 140, 140)
  for (let z = -69; z < 69; z++) {
    ctx.fillStyle = "#dcd9d2"
    ctx.fillRect(-70, z, 140, 0.055)
    for (let x = -70; x < 70; x += 2) {
      ctx.fillRect(x + z % 2, z, 0.05, 1)
    }
  }
  for (const side of [-1, 1]) {
    ctx.save()
    ctx.scale(side, side)
    ctx.fillStyle = grass
    ctx.fillRect(59.5, -67, 8, 134)
    ctx.fillRect(-59.6, 48.7, 119.2, 18.3)
    ctx.fillStyle = "#e7e0cf"
    ctx.fillRect(59.5, -1.8, 8.5, 3.6)
    ctx.fillRect(62, -68, 2.7, 136)
    ctx.fillRect(-63, 49.1, 126, 2.8)
    ctx.fillRect(4.8, 51, 10.4, 11.7)
    ctx.fillRect(18, 52, 24, 17)
    ctx.fillStyle = dock
    ctx.fillRect(-70, 67, 140, 3)
    ctx.fillRect(67, -67, 3, 134)
    ctx.fillRect(-5.8, 63, 11.6, 7)
    for (let i = -70; i < 70; i += 0.42) {
      ctx.fillStyle = random() > 0.5 ? "#e7c6a2" : "#d7ab89"
      ctx.fillRect(i, 67, 0.32, 3)
      ctx.fillRect(67, i, 3, 0.32)
    }
    ctx.restore()
  }
  ctx.fillStyle = "#f3ddb3"
  ctx.fillRect(17, 52, 47.5, 18)
  ctx.fillStyle = "#c9dbb2"
  ctx.fillRect(-47.5, 52, 29, 15)
  ctx.fillStyle = "#fff0d5"
  ctx.fillRect(18, -67, 24, 14.9)
  ctx.fillStyle = grass
  ctx.fillRect(-42, -67, 24, 14.9)
  for (const x of [-63, 63]) {
    ctx.beginPath()
    ctx.arc(x, 0, 4.1, 0, tau)
    ctx.fillStyle = "#ecdfc6"
    ctx.fill()
    ctx.lineWidth = 0.18
    ctx.strokeStyle = "#d1bb95"
    ctx.stroke()
    for (const z of [-18, 18]) {
      ctx.beginPath()
      ctx.ellipse(x, z, 3.82, 6.22, 0, 0, tau)
      ctx.strokeStyle = "#f1e1b8"
      ctx.lineWidth = 1.12
      ctx.stroke()
    }
  }
  for (let i = 0; i < 2; i++) {
    ctx.save()
    ctx.scale(i ? -1 : 1, i ? -1 : 1)
    ctx.translate(55, 0)
    boulevard(ctx, -64, 128, 8)
    ctx.translate(-55, 0)
    boulevard(ctx, 14, i === 0 ? 49 : 56, 7)
    ctx.translate(0, 31)
    ctx.rotate(Math.PI / 2)
    boulevard(ctx, -70, 130, 8)
    ctx.restore()
  }
  for (const x of [-55, 0, 55]) for (const z of [31, -31]) junction(ctx, x, z)
  plaza(ctx)
  for (let i = 0; i < 6000; i++) {
    const x = random() * 140 - 70
    const z = random() * 140 - 70
    ctx.fillStyle = random() > 0.48 ? "#ffffff35" : "#62422416"
    ctx.fillRect(x, z, random() * 0.16 + 0.08, 0.075)
  }
}

const plazaWidth = 24

function outerPlane() {
  const tile = new PlaneGeometry(140, 140, 3, 3)
  const edge = [-70, -plazaWidth / 2, plazaWidth / 2, 70]
  const { position, uv } = tile.attributes
  for (let i = 0; i < position.count; i++) {
    const x = edge[i % 4], y = -edge[Math.floor(i / 4)]
    position.setXYZ(i, x, y, 0)
    uv.setXY(i, x / 140 + 0.5, y / 140 + 0.5)
  }
  const faces = Array.from(tile.getIndex()?.array ?? [])
  faces.splice(4 * 6, 6)
  tile.setIndex(faces)
  return tile
}

export function pavingLayer(geometry: PlaneGeometry, pixels: [number, number],
                            center: [number, number], draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas")
  const { width, height } = geometry.parameters
  canvas.width = pixels[0]
  canvas.height = pixels[1]
  const ctx = canvas.getContext("2d", { alpha: false })
  if (!ctx) throw new Error("Unable to draw the island")
  ctx.scale(canvas.width / width, canvas.height / height)
  ctx.translate(width / 2 - center[0], height / 2 - center[1])
  draw(ctx)
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 4
  const mesh = new Mesh(geometry, new MeshLambertMaterial({ map }))
  mesh.rotation.x = -Math.PI / 2
  mesh.position.set(center[0], 0, center[1])
  return { ctx, mesh, map }
}

export function portGround(resolution: number) {
  return new Ground("Port Marcel", [
    pavingLayer(outerPlane(), [resolution, resolution], [0, 0], island),
    pavingLayer(new PlaneGeometry(plazaWidth, plazaWidth), [1536, 1536], [0, 0], island),
  ])
}

export class Ground {
  readonly mesh = new Group()

  constructor(name: string, private readonly layers: ReturnType<typeof pavingLayer>[]) {
    this.mesh.name = name
    for (const { mesh } of layers) this.mesh.add(mesh)
  }

  shade(x: number, z: number, radiusX: number, radiusZ: number) {
    for (const { ctx } of this.layers) {
      ctx.save()
      ctx.translate(x, z)
      ctx.scale(radiusX, radiusZ)
      const shade = ctx.createRadialGradient(0, 0, 0, 0, 0, 1.18)
      shade.addColorStop(0, "#263a4a46")
      shade.addColorStop(0.65, "#263a4a33")
      shade.addColorStop(1, "#263a4a00")
      ctx.fillStyle = shade
      ctx.fillRect(-1.18, -1.18, 2.36, 2.36)
      ctx.restore()
    }
  }

  cast(x: number, z: number, w: number, d: number, height: number) {
    const left = x - w / 2, right = x + w / 2
    const top = z - d / 2, bottom = z + d / 2
    const offset = height * 0.45
    const edge = Math.min(0.38, height * 0.07)
    for (const { ctx } of this.layers) {
      ctx.fillStyle = "#2b415d11"
      for (const blur of [-edge, 0, edge]) {
        ctx.beginPath()
        ctx.moveTo(left, top)
        ctx.lineTo(left + offset, top - offset - blur)
        ctx.lineTo(right + offset + blur, top - offset - blur)
        ctx.lineTo(right + offset + blur, bottom - offset)
        ctx.lineTo(right, bottom)
        ctx.lineTo(left, bottom)
        ctx.fill()
      }
      ctx.fillStyle = "#1f304116"
      ctx.fillRect(left - 0.12, top - 0.12, w + 0.24, d + 0.24)
    }
  }

  dispose() {
    for (const { mesh, map } of this.layers) {
      mesh.geometry.dispose()
      mesh.material.dispose()
      map.dispose()
    }
  }
}
