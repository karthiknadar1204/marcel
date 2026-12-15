import {
  BufferGeometry,
  CanvasTexture,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  SRGBColorSpace,
} from "three"
import { landmarks, lots } from "../layout"
import { scoreboards } from "./scoreboards"
import { accent } from "./facades"
import type { Studio } from "../types"

const facades = [...lots, ...landmarks]
const tileSize = 512
const tileHeight = 224
const columns = 8
const atlasWidth = tileSize * columns
const atlasHeight = tileHeight * Math.ceil(facades.length / columns)
const scale = 0.625
const signs = [
  ...lots.map((l) => "Open plot · " + String(l.slot + 1).padStart(2, "0")),
  ...landmarks.map((l) => l.name),
]
const night = "#132b3d"
const paper = "#fff9e8"

function contrast(color: string) {
  const channel = (i: number) => Math.pow(parseInt(color.slice(i, i + 2), 16) / 255, 2.2)
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5) > 0.28 ? night : paper
}

function shortText(value: string, limit: number) {
  return value.length <= limit
    ? value
    : Array.from(value)
        .slice(0, limit - 1)
        .join("") + "…"
}

function paintTile(ctx: CanvasRenderingContext2D, slot: number, studio: Studio | undefined) {
  const name = studio?.name ?? signs[slot]
  const color = studio?.color ?? accent(slot)
  const highlight = contrast(color)
  const initial = !studio && slot < lots.length ? "+" : Array.from(name)[0]?.toUpperCase() || "+"
  const domain = studio
    ? new URL(studio.url).hostname.replace(/^www\./, "")
    : slot < lots.length
      ? "Add project"
      : "Port Marcel"
  const x = (slot % columns) * tileSize
  const y = Math.floor(slot / columns) * tileHeight

  ctx.save()
  ctx.translate(x, y)
  ctx.fillStyle = color
  ctx.fillRect(0, 0, tileSize, tileHeight)
  ctx.textAlign = "center"
  ctx.textBaseline = "middle"
  ctx.fillStyle = highlight
  ctx.font = (slot % 4 === 1 && !studio ? "italic 700 46px Georgia" : "800 44px Arial") + ", sans-serif"
  ctx.fillText(shortText(name, 27), 256, 35, 468)
  ctx.fillRect(292, 84, 116, 116)
  ctx.fillStyle = color
  ctx.font = "900 90px Arial, sans-serif"
  ctx.fillText(initial, 350, 149, 102)

  ctx.fillStyle = night
  ctx.fillRect(0, 74, 264, 150)
  ctx.fillStyle = color
  ctx.fillRect(4, 79, 256, 139)
  ctx.fillStyle = highlight
  ctx.font = "900 76px Arial, sans-serif"
  ctx.fillText(initial, 132, 137)
  ctx.font = "600 15px Arial, sans-serif"
  ctx.fillText(shortText(domain, 32), 132, 194, 232)

  ctx.fillStyle = paper
  ctx.fillRect(427, 78, 82, 142)
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(468, 120, 34, Math.PI, Math.PI * 2)
  ctx.fill()
  for (let i = 0; i < 7; i++) ctx.fillRect(434, 122 + i * 8, 68, 7 - i)
  ctx.font = "bold 18px Arial, sans-serif"
  ctx.fillStyle = night
  ctx.fillText(String(slot + 1).padStart(2, "0"), 468, 195)
  ctx.restore()
}

function atlasGeometry(occupied: Set<number>, visiting: number | undefined) {
  const geometry = new BufferGeometry()
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  for (const { slot, x, z, dir } of facades) {
    function label(
      cx: number,
      cy: number,
      cz: number,
      width: number,
      height: number,
      sx: number,
      sy: number,
      sw: number,
      sh: number,
      angle = 0,
    ) {
      const dx = (dir * width * Math.cos(angle)) / 2
      const dz = (-dir * width * Math.sin(angle)) / 2
      const mx = x + cx * dir
      const mz = z + cz * dir
      const lo = cy - height / 2,
        hi = cy + height / 2
      const i = positions.length / 3
      positions.push(mx - dx, lo, mz - dz, mx + dx, lo, mz + dz, mx + dx, hi, mz + dz, mx - dx, hi, mz - dz)
      const u = ((slot % columns) * tileSize + sx) / atlasWidth
      const v = 1 - (Math.floor(slot / columns) * tileHeight + sy) / atlasHeight
      const end = u + sw / atlasWidth,
        bottom = v - sh / atlasHeight
      uvs.push(u, bottom, end, bottom, end, v, u, v)
      indices.push(i, i + 1, i + 2, i + 2, i + 3, i)
    }
    if (slot === visiting) continue
    if (occupied.has(slot)) {
      label(0, 4.04, 4.39, 8.39, 0.97, 3, 3, 506, 62)
      label(0, 2.34, -3.87, 5.28, 3.02, 2, 76, 260, 146)
      label(4.26, 2.3, -3.83, 1.06, 1.91, 429, 80, 78, 138)
      continue
    }
    label(0, 3.88, 4.974, 8.45, 1.07, 3, 3, 506, 62)
    label(-2.63, 1.79, 4.18, 2.64, 1.5, 2, 76, 260, 146)
    label(3.1, 1.67, 3.74, 0.86, 1.48, 429, 80, 78, 138)
    for (const sign of [-1, 1]) {
      label(4.42 + sign * 0.077, 3.24, 5.48, 0.87, 0.87, 286, 78, 128, 128, (sign * Math.PI) / 2)
      label(sign * 4.94, 2.55, 0, 2.6, 2.6, 286, 78, 128, 128, (sign * Math.PI) / 2)
    }
  }
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3))
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  return geometry
}

export class Signs {
  private readonly ctx: CanvasRenderingContext2D
  private readonly texture: CanvasTexture
  private readonly scores = scoreboards()
  private readonly marks = new Map<number, string>()
  readonly mesh: Mesh<BufferGeometry, MeshBasicMaterial>

  constructor() {
    const canvas = document.createElement("canvas")
    canvas.width = atlasWidth * scale
    canvas.height = atlasHeight * scale
    const ctx = canvas.getContext("2d", { alpha: false })
    if (!ctx) throw new Error("Unable to draw project signs")
    ctx.scale(scale, scale)
    this.ctx = ctx
    this.texture = new CanvasTexture(canvas)
    this.texture.colorSpace = SRGBColorSpace
    this.texture.anisotropy = 4
    this.mesh = new Mesh(atlasGeometry(new Set(), undefined), new MeshBasicMaterial({ map: this.texture }))
    this.mesh.add(this.scores.mesh)
    this.mesh.name = "Studio signs"
  }

  private arrangement = ""
  refresh(studios: Studio[], visiting: number | undefined) {
    this.scores.refresh(studios, visiting)
    const key = JSON.stringify([visiting, studios.map((s) => s.slot)])
    if (key !== this.arrangement) {
      this.mesh.geometry.dispose()
      this.mesh.geometry = atlasGeometry(new Set(studios.map((s) => s.slot)), visiting)
      this.arrangement = key
    }
    const byLot = new Map(studios.map((studio) => [studio.slot, studio]))
    for (const { slot } of facades) {
      const studio = byLot.get(slot)
      const key = JSON.stringify([studio?.name, studio?.color, studio?.url, studio?.banner])
      if (key === this.marks.get(slot)) continue
      this.marks.set(slot, key)
      paintTile(this.ctx, slot, studio)
      this.texture.needsUpdate = true
      if (studio?.banner) this.banner(slot, key, studio.banner)
    }
  }

  private banner(slot: number, key: string, url: string) {
    if (!url.startsWith("data:image/jpeg;base64,") && !url.startsWith("/api/world/studios/")) return
    const image = new Image()
    image.onload = () => {
      if (this.marks.get(slot) !== key) return
      const scale = Math.max(252 / image.width, 137 / image.height)
      const sx = (image.width - 252 / scale) / 2
      const sy = (image.height - 137 / scale) / 2
      const x = (slot % columns) * tileSize + 6
      const y = Math.floor(slot / columns) * tileHeight + 80
      this.ctx.drawImage(image, sx, sy, 252 / scale, 137 / scale, x, y, 252, 137)
      this.texture.needsUpdate = true
    }
    image.src = url
  }

  dispose() {
    this.scores.dispose()
    this.marks.clear()
    this.texture.dispose()
    this.mesh.material.dispose()
    this.mesh.geometry.dispose()
  }
}
