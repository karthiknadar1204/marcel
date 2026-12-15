import { BufferGeometry, CanvasTexture, Float32BufferAttribute, Mesh, MeshBasicMaterial, SRGBColorSpace } from "three"
import type { Batch } from "../shapes"

const width = 768
const row = 72
const night = "#102c43"
const white = "#fff8e7"

function aircraft(ctx: CanvasRenderingContext2D) {
  ctx.save()
  ctx.translate(row / 2, row / 2)
  ctx.scale(row / 24, row / 24)
  ctx.rotate(Math.PI * 0.22)
  for (const side of [1, -1]) {
    ctx.scale(side, 1)
    ctx.beginPath()
    ctx.moveTo(0, -10)
    ctx.quadraticCurveTo(1.6, -9.8, 1.6, -6.5)
    ctx.lineTo(1.6, -2.5)
    ctx.lineTo(9.6, 1.6)
    ctx.lineTo(9.6, 4.3)
    ctx.lineTo(1.45, 1.88)
    ctx.lineTo(0.92, 6)
    ctx.lineTo(3.75, 8)
    ctx.lineTo(3.75, 9.42)
    ctx.lineTo(0, 8.76)
    ctx.fill()
  }
  ctx.restore()
}

export class Wayfinding {
  private readonly ctx: CanvasRenderingContext2D
  private readonly vertices: number[] = []
  private readonly uvs: number[] = []
  private readonly indices: number[] = []

  constructor(rows = 16) {
    const canvas = document.createElement("canvas")
    canvas.width = width
    canvas.height = rows * row
    const ctx = canvas.getContext("2d", { alpha: false })
    if (!ctx) throw new Error("Unable to paint airport signs")
    this.ctx = ctx
  }

  board(b: Batch, x: number, y: number, z: number, angle: number, w: number, h: number,
        text: string, bg = night, ink = white, jet = false) {
    b.box(x, y, z, w + 0.1, h + 0.1, 0.19, night, angle)
    const ctx = this.ctx
    const slot = this.vertices.length / 12
    const size = Math.min(width, w / h * row)
    const logo = jet ? row : 0
    ctx.save()
    ctx.translate(0, row * slot)
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, width, row)
    ctx.fillStyle = ink
    if (jet) aircraft(ctx)
    ctx.textBaseline = "middle"
    ctx.textAlign = "center"
    ctx.font = "800 50px Arial, sans-serif"
    ctx.fillText(text, (size + logo) / 2, row * 0.54, size * 0.92 - logo)
    ctx.restore()

    const c = Math.cos(angle), s = Math.sin(angle)
    const cx = x + 0.112 * s, cz = z + 0.112 * c
    const dx = w * c / 2, dz = -w * s / 2, low = y - h / 2, high = y + h / 2
    const i = this.vertices.length / 3
    this.vertices.push(cx - dx, low, cz - dz, cx + dx, low, cz + dz, cx + dx, high, cz + dz, cx - dx, high, cz - dz)
    const height = ctx.canvas.height
    const u = 2 / width, v = 1 - (slot * row + 2) / height, bottom = v - (row - 4) / height
    this.uvs.push(u, bottom, size / width - u, bottom, size / width - u, v, u, v)
    this.indices.push(i, i + 1, i + 2, i + 2, i + 3, i)
  }

  finish() {
    const geometry = new BufferGeometry()
    geometry.setAttribute("position", new Float32BufferAttribute(this.vertices, 3))
    geometry.setAttribute("uv", new Float32BufferAttribute(this.uvs, 2))
    geometry.setIndex(this.indices)
    const map = new CanvasTexture(this.ctx.canvas)
    map.colorSpace = SRGBColorSpace
    map.anisotropy = 4
    const mesh = new Mesh(geometry, new MeshBasicMaterial({ map }))
    mesh.name = "Wayfinding"
    return {
      mesh,
      dispose() {
        mesh.geometry.dispose()
        mesh.material.dispose()
        map.dispose()
      },
    }
  }
}
