import { CanvasTexture, Mesh, MeshLambertMaterial, PlaneGeometry, SRGBColorSpace } from "three"
import { randomSequence } from "./shapes"

const paving = "#dfd5c6"
const cycleLane = "#759fa0"
const road = "#657381"
const curb = "#fff1d3"
const grass = "#a8cb83"
const dock = "#d19968"
const tau = Math.PI * 2

function disc(ctx: CanvasRenderingContext2D, radius: number, color: string) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(0, 0, radius, 0, tau)
  ctx.fill()
}

function plaza(ctx: CanvasRenderingContext2D) {
  ctx.save()
  ctx.fillStyle = "#8cbeba"
  for (const side of [-1, 1]) {
    ctx.fillRect(-49.5, side * 11.3, 99, 0.33)
    ctx.fillRect(-49.5, side * 11.3 + 0.5, 99, 0.1)
  }
  disc(ctx, 11.8, "#88aba4")
  disc(ctx, 11.5, "#fff4d7")
  disc(ctx, 11.24, "#deab74")
  disc(ctx, 11.05, "#eed7b9")
  for (let i = 0; i < 24; i++) {
    ctx.rotate(tau / 24)
    ctx.beginPath()
    ctx.arc(0, 0, 10.92, -tau / 48, tau / 48)
    ctx.lineTo(6.2, 0)
    ctx.fillStyle = i % 2 ? "#ffe9c9" : "#fce2bf"
    ctx.fill()
    for (let j = 0; j < 4; j++) {
      ctx.fillStyle = "#cba381"
      ctx.fillRect(6 + j * 1.22, -0.04, 1.15, 0.08)
    }
    ctx.save()
    ctx.translate(10.5, 0)
    ctx.rotate(Math.PI / 4)
    ctx.fillStyle = "#b28560"
    ctx.fillRect(-0.15, -0.15, 0.3, 0.3)
    ctx.restore()
  }
  disc(ctx, 6.1, "#85a9a8")
  disc(ctx, 5.96, "#fff0d4")
  disc(ctx, 5.7, "#a2c5be")
  disc(ctx, 5.42, "#efe2ca")
  disc(ctx, 3.85, "#d1b08b")
  disc(ctx, 3.72, "#eccea8")
  ctx.restore()
}

function boulevard(ctx: CanvasRenderingContext2D, from: number, length: number, width: number) {
  const edge = width / 2
  ctx.fillStyle = road
  ctx.fillRect(-edge, from, width, length)
  for (const side of [-1, 1]) {
    ctx.fillStyle = cycleLane
    ctx.fillRect(side * (edge - 0.45) - 0.38, from, 0.76, length)
    ctx.fillStyle = "#f3eccc"
    ctx.fillRect(side * (edge - 0.9) - 0.05, from, 0.1, length)
    ctx.fillStyle = curb
    for (let i = from; i < from + length; i += 2) {
      ctx.fillRect(side * edge - 0.095, i, 0.19, 1.92)
    }
  }
  ctx.fillStyle = "#f9d686"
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
  ctx.fillStyle = "#bde1aa"
  for (let z = -69; z < 69; z++) {
    ctx.fillStyle = "#c8bdae"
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
    ctx.fillStyle = "#e4d9be"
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
      ctx.fillStyle = random() > 0.5 ? "#eaaf7a" : "#bb8359"
      ctx.fillRect(i, 67, 0.32, 3)
      ctx.fillRect(67, i, 3, 0.32)
    }
    ctx.restore()
  }
  ctx.fillStyle = "#f7d198"
  ctx.fillRect(17, 52, 47.5, 18)
  ctx.fillStyle = "#add493"
  ctx.fillRect(-47.5, 52, 29, 15)
  ctx.fillStyle = "#fff0d5"
  ctx.fillRect(-42, -67, 24, 14.9)
  for (let i = 0; i < 2; i++) {
    ctx.save()
    ctx.scale(i ? -1 : 1, i ? -1 : 1)
    ctx.translate(55, 0)
    boulevard(ctx, -64, 128, 8)
    ctx.translate(-55, 0)
    boulevard(ctx, 14, 49, 7)
    ctx.translate(0, 31)
    ctx.rotate(Math.PI / 2)
    boulevard(ctx, -60, 120, 8)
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

export class Ground {
  private readonly ctx: CanvasRenderingContext2D
  readonly mesh: Mesh<PlaneGeometry, MeshLambertMaterial>
  private readonly texture: CanvasTexture

  constructor(resolution: number) {
    const canvas = document.createElement("canvas")
    canvas.width = canvas.height = resolution
    const ctx = canvas.getContext("2d", { alpha: false })
    if (!ctx) throw new Error("Unable to draw the island")
    this.ctx = ctx
    ctx.scale(resolution / 140, resolution / 140)
    ctx.translate(70, 70)
    island(ctx)
    this.texture = new CanvasTexture(canvas)
    this.texture.colorSpace = SRGBColorSpace
    this.texture.anisotropy = 4
    this.mesh = new Mesh(new PlaneGeometry(140, 140), new MeshLambertMaterial({ map: this.texture }))
    this.mesh.rotation.x = -Math.PI / 2
    this.mesh.name = "Port Marcel"
  }

  shade(x: number, z: number, radiusX: number, radiusZ: number) {
    const ctx = this.ctx
    ctx.beginPath()
    ctx.ellipse(x, z, radiusX, radiusZ, 0, 0, tau)
    ctx.fillStyle = "#1f315834"
    ctx.fill()
  }

  cast(x: number, z: number, w: number, d: number, height: number) {
    const ctx = this.ctx
    const left = x - w / 2, right = x + w / 2
    const top = z - d / 2, bottom = z + d / 2
    const offset = height * 0.55
    ctx.beginPath()
    ctx.moveTo(left, top)
    ctx.lineTo(left + offset, top - offset)
    ctx.lineTo(right + offset, top - offset)
    ctx.lineTo(right + offset, bottom - offset)
    ctx.lineTo(right, bottom)
    ctx.lineTo(left, bottom)
    ctx.fillStyle = "#1d2c5838"
    ctx.fill()
    ctx.fillStyle = "#2627351a"
    ctx.fillRect(left - 0.19, top - 0.19, w + 0.38, d + 0.38)
  }

  dispose() {
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
    this.texture.dispose()
  }
}
