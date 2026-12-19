import { Group, PlaneGeometry } from "three"
import { deckHeight, highways, inside, type regions } from "../../region"
import type { Obstacle } from "../../types"
import type { Wayfinding } from "../airport/signs"
import { Ground, pavingLayer } from "../ground"
import { Batch, randomSequence, type Shapes } from "../shapes"

export type Region = (typeof regions)[number]
const asphalt = "#808f95"
const chalk = "#fff8e7"
const steel = "#304652"
const yellow = "#fad396"
const colors = ["#e37050", "#367e8f", "#4a8995", "#e68753", "#55808b", "#c9794b", "#d5644c", "#419692", "#458d8a", "#df9755"]

export function districtSurface(area: Region) {
  const pixels = area.d > 500 ? 3.5 : area.w < 100 ? 6 : 4.5
  const width = Math.ceil(area.w * pixels), height = Math.ceil(area.d * pixels)
  function paint(ctx: CanvasRenderingContext2D) {
    const random = randomSequence(234)
    const x0 = area.x - area.w / 2, z0 = area.z - area.d / 2
    ctx.fillStyle = area.color
    ctx.fillRect(x0, z0, area.w, area.d)
    ctx.strokeStyle = "#f4d8ad"
    ctx.lineWidth = 3
    ctx.strokeRect(x0 + 1.5, z0 + 1.5, area.w - 3, area.d - 3)
    for (let i = 0; i < area.w * area.d / 13; i++) {
      ctx.fillStyle = i % 2 ? "#fef3cd18" : "#653f4212"
      ctx.fillRect(x0 + random() * area.w, z0 + random() * area.d, 1.8 + random() * 2.4, 0.45)
    }
    for (const road of highways) {
      const n = Math.max(road.w, road.d)
      ctx.save()
      ctx.translate(road.x, road.z)
      if (road.w > road.d) ctx.rotate(Math.PI / 2)
      ctx.fillStyle = "#e2d5bd"
      ctx.fillRect(-8.5, -n / 2, 17, n)
      ctx.fillStyle = asphalt
      ctx.fillRect(-6, -n / 2, 12, n)
      for (const side of [-1, 1]) {
        ctx.fillStyle = chalk
        ctx.fillRect(side * 5.76 - 0.1, -n / 2, 0.2, n)
        ctx.fillRect(side * 4.35 - 0.1, -n / 2, 0.2, n)
        ctx.fillStyle = yellow
        for (let i = -n / 2; i < n / 2 - 3; i += 6) ctx.fillRect(side * 0.26 - 0.1, i, 0.2, 3.5)
      }
      ctx.restore()
    }
    for (const a of highways) {
      if (a.w < a.d) continue
      for (const b of highways) {
        if (b.w > b.d || !inside(a, b.x, a.z, 0) || !inside(b, b.x, a.z, 0)) continue
        ctx.save()
        ctx.translate(b.x, a.z)
        ctx.fillStyle = asphalt
        ctx.fillRect(-6, -6, 12, 12)
        for (let i = 0; i < 4; i++) {
          ctx.rotate(Math.PI / 2)
          const x = [0, -12, 0, 12][i], z = [12, 0, -12, 0][i]
          if (!inside(i % 2 ? a : b, b.x + x, a.z + z, 0)) continue
          ctx.fillStyle = asphalt
          ctx.fillRect(-6, 5, 12, 4.5)
          ctx.fillStyle = chalk
          for (let j = -5; j <= 5; j++) ctx.fillRect(j - 0.33, 6.6, 0.66, 2.1)
        }
        ctx.restore()
      }
    }
  }
  return new Ground(area.name, [pavingLayer(new PlaneGeometry(area.w, area.d), [width, height], [area.x, area.z], paint)])
}

const departures = ["Downtown", "Pine Harbor", "Pine Harbor", "Sunset Keys"]

export function viaduct(shapes: Shapes, span: Obstacle, index: number, signs: Wayfinding) {
  const root = new Group()
  const b = new Batch()
  const accent = colors[index]
  const length = Math.max(span.w, span.d)
  const count = Math.ceil(length / 2.5)
  const step = length / count
  const horizontal = span.w > span.d
  const angle = horizontal ? 0 : Math.PI / 2
  b.place(span.x, 0, span.z, angle)
  function yAt(x: number) {
    return deckHeight(length, length / 2 - Math.abs(x))
  }
  for (let i = 0; i < count; i++) {
    const x1 = i * step - length / 2, x2 = x1 + step
    const y1 = yAt(x1), y2 = yAt(x2)
    const slope = Math.atan2(y2 - y1, step)
    const n = Math.hypot(step, y2 - y1)
    const x = x1 + step / 2, y = (y1 + y2) / 2
    b.box(x, y - 0.42, 0, n + 0.018, 0.84, 12, asphalt, 0, slope)
    for (const side of [-1, 1]) {
      if (i % 2 === 0) b.box(x, y + 0.017, side * 0.26, n * 0.86, 0.042, 0.18, yellow, 0, slope)
      b.box(x, y + 0.008, side * 4.32, n, 0.048, 0.18, chalk, 0, slope)
      b.box(x, y + 0.045, side * 5.2, n + 0.024, 0.112, 1.51, "#d6d5c6", 0, slope)
      b.box(x, y + 0.53, side * 5.84, 0.14, 1.03, 0.13, steel)
      b.box(x, y + 1.04, side * 5.84, n + 0.12, 0.15, 0.19, accent, 0, slope)
      if (i % 4 === 0) b.shape("glow", x, y + 1.18, side * 5.84, 0.33, 0.18, 0.22, "#ffe191")
    }
  }
  for (const s of [-1, 1]) {
    const x = length * 0.24 * s, y = yAt(x)
    b.box(x, y / 2 - 0.75, 0, 2.72, y + 0.23, 11.82, "#7c8c92")
    for (const side of [-1, 1]) {
      const z = 6.08 * side
      b.box(x, y + 6.67, z, 1.18, 14.85, 1.02, accent)
      b.box(x, y + 14.2, z, 1.36, 0.43, 1.16, chalk)
      b.shape("glow", x, y + 14.59, z, 0.37, 0.44, 0.36, "#ff6253")
      for (let i = 1; i <= 6; i++) {
        for (const dir of [-1, 1]) {
          const end = x + i * length * 0.038 * dir
          b.beam([x, y + 7.21 + i, z], [end, yAt(end) + 0.48, z], 0.094, 0.094, chalk)
        }
      }
    }
    b.box(x, y + 8.37, 0, 0.85, 0.72, 12.1, accent)
    b.shape("glow", x, y + 7.99, 0, 0.46, 0.091, 6.81, "#ffdf9f")
    if (index >= 4 || (index === 1 || index === 2 ? s > 0 : s < 0)) continue
    b.box(x, y + 7.67, 0, 0.1, 1.38, 4.19, steel)
    signs.board(b, span.x + x * Math.cos(angle), y + 6.84, span.z - x * Math.sin(angle), angle + s * Math.PI / 2,
      8.2, 1.85, departures[index] + " ↑", "#10645e")
  }
  b.finish(shapes, root)
  return root
}
