import { BufferGeometry, CanvasTexture, Float32BufferAttribute, Mesh, MeshBasicMaterial, SRGBColorSpace } from "three"
import { lots } from "../layout"
import type { Studio } from "../types"

const width = 240
const height = 34
const columns = 8
const rows = Math.ceil(lots.length / columns)
const count = Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 })

function drawScore(ctx: CanvasRenderingContext2D, studio: Studio) {
  const { slot, votes, rank, visits } = studio
  const x = slot % columns * width
  const y = Math.floor(slot / columns) * height
  const winner = rank === 1 && votes
  ctx.save()
  ctx.translate(x, y)
  ctx.fillStyle = "#172738"
  ctx.fillRect(0, 0, width, height)
  ctx.fillStyle = winner ? "#ffcf57" : "#344a61"
  ctx.fillRect(0, 0, 72, height)
  ctx.textAlign = "center"
  ctx.textBaseline = "middle"
  ctx.fillStyle = winner ? "#222531" : "#fff"
  ctx.font = "bold 22px Arial, sans-serif"
  ctx.fillText(rank ? "#" + rank : "—", 36, 18, 61)
  ctx.fillStyle = "#9afad3"
  ctx.fillText(count.format(votes ?? 0), 124, 18, 52)
  ctx.beginPath()
  ctx.moveTo(88, 10)
  ctx.lineTo(80, 22)
  ctx.lineTo(96, 22)
  ctx.fill()
  ctx.fillStyle = "#fff"
  ctx.fillText(count.format(visits), 205, 18, 54)
  ctx.beginPath()
  ctx.ellipse(165, 17, 10, 7, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.arc(165, 17, 4, 0, Math.PI * 2)
  ctx.fillStyle = "#172738"
  ctx.fill()
  ctx.restore()
}

export function scoreboards() {
  const canvas = document.createElement("canvas")
  canvas.width = columns * width
  canvas.height = rows * height
  const ctx = canvas.getContext("2d", { alpha: false })
  if (!ctx) throw new Error("Unable to draw studio scores")
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 4
  const mesh = new Mesh(new BufferGeometry(), new MeshBasicMaterial({ map }))
  mesh.name = "Weekly studio scores"
  const keys = new Map<number, string>()
  let previous = ""
  return {
    mesh,
    refresh(studios: Studio[], visiting: number | undefined) {
      const entries = studios.filter(s => s.status === "active" && s.slot !== visiting && lots[s.slot])
      for (const studio of entries) {
        const key = [studio.rank, studio.votes, studio.visits].join(",")
        if (key === keys.get(studio.slot)) continue
        drawScore(ctx, studio)
        keys.set(studio.slot, key)
        map.needsUpdate = true
      }
      mesh.visible = entries.length > 0
      const current = entries.map(s => s.slot).join(",")
      if (!mesh.visible || current === previous) return
      previous = current
      const coordinates: number[] = []
      const uvs: number[] = []
      const indices: number[] = []
      for (const { slot } of entries) {
        const { dir, x, z } = lots[slot]
        const edge = z + 4.39 * dir
        const left = x - 2.27 * dir
        const right = x + 2.27 * dir
        const u = slot % columns * width
        const v = Math.floor(slot / columns) * height
        const a = (u + 2) / canvas.width, b = (u + width - 2) / canvas.width
        const top = 1 - (v + 2) / canvas.height, bottom = 1 - (v + height - 2) / canvas.height
        const i = coordinates.length / 3
        coordinates.push(left, 2.94, edge, right, 2.94, edge, right, 3.51, edge, left, 3.51, edge)
        uvs.push(a, bottom, b, bottom, b, top, a, top)
        indices.push(i, i + 1, i + 2, i, i + 2, i + 3)
      }
      mesh.geometry.dispose()
      mesh.geometry = new BufferGeometry()
      mesh.geometry.setAttribute("position", new Float32BufferAttribute(coordinates, 3))
      mesh.geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2))
      mesh.geometry.setIndex(indices)
    },
    dispose() {
      mesh.geometry.dispose()
      mesh.material.dispose()
      map.dispose()
    },
  }
}
