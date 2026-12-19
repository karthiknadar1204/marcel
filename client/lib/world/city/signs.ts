import {
  BufferGeometry,
  CanvasTexture,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
  SRGBColorSpace,
  type Vector3,
} from "three"
import { studioLogo } from "../identity"
import { frameFor } from "../interior/artwork"
import { blend } from "../interior/materials"
import { landmarks, lots } from "../layout"
import { deckHeight, openPlot, studioScale } from "./pavilion"
import { scoreboards } from "./scoreboards"
import { accent } from "./facades"
import type { Furniture, Studio } from "../types"

const facades = [...lots, ...landmarks]
const tileSize = 512
const tileHeight = 224
const columns = 8
const atlasWidth = tileSize * columns
const atlasHeight = tileHeight * Math.ceil(facades.length / columns)
const scale = 0.625
const artTiles = [[270, 76], [346, 76], [270, 150]] as const
const signs = [
  ...lots.map((l) => "Open plot · " + String(l.slot + 1).padStart(2, "0")),
  ...landmarks.map((l) => l.name),
]
const night = "#243f45"
const paper = "#fffcf5"

function artwork(studio: Studio | undefined) {
  return studio?.furniture?.filter((item): item is Furniture & { image: string } =>
    !!item.image && !!frameFor(item.kind),
  ).slice(0, artTiles.length) ?? []
}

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

export function paintTile(ctx: CanvasRenderingContext2D, slot: number, studio: Studio | undefined) {
  const name = studio?.name ?? signs[slot]
  const vacant = !studio && slot < lots.length
  const color = studio?.color ?? (vacant ? blend(accent(slot), paper, 0.75) : accent(slot))
  const highlight = contrast(color)
  const initial = !studio && slot < lots.length ? "+" : Array.from(name)[0]?.toUpperCase() || "+"
  const domain = studio
    ? new URL(studio.url).hostname.replace(/^www\./, "")
    : slot < lots.length
      ? "Add project"
      : "Port Marcel"

  ctx.fillStyle = studio ? paper : color
  ctx.fillRect(0, 0, tileSize, tileHeight)
  ctx.textAlign = "center"
  ctx.textBaseline = "middle"
  ctx.fillStyle = studio ? night : vacant ? "#4f6b6f" : highlight
  ctx.font = studio ? "bold 51px Arial, sans-serif" : "600 39px Arial, sans-serif"
  ctx.fillText(shortText(name, 27), 256, 36, 468)
  ctx.fillStyle = highlight
  ctx.fillRect(292, 84, 116, 116)
  ctx.fillStyle = color
  ctx.font = "900 90px Arial, sans-serif"
  ctx.fillText(initial, 350, 149, 102)

  ctx.fillStyle = night
  ctx.fillRect(0, 74, 264, 150)
  ctx.fillStyle = studio ? blend(color, paper, 0.1) : color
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
}

export function paintLogo(ctx: CanvasRenderingContext2D, image: HTMLImageElement) {
  if (image.width > image.height * 1.3) ctx.drawImage(image, 6, 80, 252, 137)
  else ctx.drawImage(image, 84, 85, 96, 96)
}

export function atlasGeometry(occupied: Map<number, Studio>, visiting: number | undefined) {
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
      floor = false,
    ) {
      const dx = (dir * width * Math.cos(angle)) / 2
      const dz = (-dir * width * Math.sin(angle)) / 2
      const mx = x + cx * dir
      const mz = z + cz * dir
      const hx = floor ? dir * height * Math.sin(angle) / 2 : 0
      const hz = floor ? dir * height * Math.cos(angle) / 2 : 0
      const hy = floor ? 0 : height / 2
      const i = positions.length / 3
      positions.push(
        mx - dx + hx, cy - hy, mz - dz + hz,
        mx + dx + hx, cy - hy, mz + dz + hz,
        mx + dx - hx, cy + hy, mz + dz - hz,
        mx - dx - hx, cy + hy, mz - dz - hz,
      )
      const u = ((slot % columns) * tileSize + sx) / atlasWidth
      const v = 1 - (Math.floor(slot / columns) * tileHeight + sy) / atlasHeight
      const end = u + sw / atlasWidth,
        bottom = v - sh / atlasHeight
      uvs.push(u, bottom, end, bottom, end, v, u, v)
      indices.push(i, i + 1, i + 2, i + 2, i + 3, i)
    }
    if (slot === visiting) continue
    const studio = occupied.get(slot)
    if (studio || openPlot(slot)) {
      label(0, 3.46, -3.88, 7.8, 1.07, 3, 3, 506, 62)
      label(0, 1.63, -3.88, 4.58, 2.39, 2, 76, 260, 146)
      label(3.74, 1.6, -3.88, 1.02, 1.82, 429, 80, 78, 138)
      for (const [i, item] of artwork(studio).entries()) {
        const frame = frameFor(item.kind)!
        const size = studioScale * (item.scale ?? 1)
        const angle = -item.turn * Math.PI / 2
        const [u, v] = artTiles[i]
        const floor = item.kind === "rug"
        label(
          item.x * studioScale + Math.sin(angle) * frame.z * size,
          deckHeight + (floor ? 0.045 : 0.02 * studioScale + frame.y * size),
          item.z * studioScale + Math.cos(angle) * frame.z * size,
          frame.w * size, frame.h * size,
          u + 2, v + 2, 66, 66, angle, floor,
        )
      }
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
  private readonly marks = new Map<number, (string | undefined)[]>()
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
    this.mesh = new Mesh(new BufferGeometry(), new MeshBasicMaterial({ map: this.texture }))
    this.mesh.add(this.scores.mesh)
    this.mesh.name = "Studio signs"
  }

  private readonly pending = new Map<number, { radius: number; load: () => void }[]>()
  private nextCheck = 0

  update(time: number, position: Vector3) {
    if (!this.pending.size || time < this.nextCheck) return
    this.nextCheck = time + 0.15
    for (const [slot, tasks] of this.pending) {
      const lot = lots[slot]
      const distanceSq = (position.x - lot.x) ** 2 + (position.z - lot.z) ** 2 + position.y ** 2
      for (let i = tasks.length - 1; i >= 0; i--) {
        if (distanceSq > tasks[i].radius ** 2) continue
        tasks[i].load()
        tasks.splice(i, 1)
      }
      if (!tasks.length) this.pending.delete(slot)
    }
  }

  private arrangement = ""
  refresh(studios: Studio[], visiting: number | undefined) {
    this.scores.refresh(studios, visiting)
    const byLot = new Map(studios.map((studio) => [studio.slot, studio]))
    const key = JSON.stringify([visiting, studios.map(s => [
      s.slot, artwork(s).map(a => [a.kind, a.x, a.z, a.turn, a.scale]),
    ])])
    if (key !== this.arrangement) {
      this.mesh.geometry.dispose()
      this.mesh.geometry = atlasGeometry(byLot, visiting)
      this.arrangement = key
    }
    for (const { slot } of facades) {
      const studio = byLot.get(slot)
      const pieces = artwork(studio)
      const marks = [studio?.name, studio?.color, studio?.url, studio?.banner, ...pieces.map(a => a.image)]
      const previous = this.marks.get(slot)
      if (previous?.length === marks.length && marks.every((mark, i) => mark === previous[i])) continue
      this.pending.delete(slot)
      this.marks.set(slot, marks)
      this.draw(slot, () => {
        paintTile(this.ctx, slot, studio)
        for (const [i, piece] of pieces.entries()) {
          const [x, y] = artTiles[i]
          this.ctx.fillStyle = piece.color ?? studio?.color ?? paper
          this.ctx.fillRect(x, y, 70, 70)
        }
      })
      if (!studio) continue
      const logo = studioLogo(studio)
      if (logo) this.image(slot, marks, logo, 56, image => paintLogo(this.ctx, image))
      for (const [i, item] of pieces.entries()) {
        this.image(slot, marks, item.image, 12, image => {
          const [x, y] = artTiles[i]
          this.ctx.drawImage(image, x, y, 70, 70)
        })
      }
    }
  }

  private draw(slot: number, render: () => void) {
    this.ctx.save()
    this.ctx.translate((slot % columns) * tileSize, Math.floor(slot / columns) * tileHeight)
    render()
    this.ctx.restore()
    this.texture.needsUpdate = true
  }

  private image(
    slot: number,
    marks: (string | undefined)[],
    source: string,
    radius: number,
    draw: (image: HTMLImageElement) => void,
  ) {
    const tasks = this.pending.get(slot) ?? []
    tasks.push({
      radius,
      load: () => {
        const image = new Image()
        image.decoding = "async"
        image.onload = () => {
          if (this.marks.get(slot) === marks) this.draw(slot, () => draw(image))
        }
        image.src = source
      },
    })
    this.pending.set(slot, tasks)
  }

  dispose() {
    this.scores.dispose()
    this.pending.clear()
    this.marks.clear()
    this.texture.dispose()
    this.mesh.material.dispose()
    this.mesh.geometry.dispose()
  }
}
