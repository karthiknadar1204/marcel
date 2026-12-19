import { CanvasTexture, Group, Mesh, MeshLambertMaterial, PlaneGeometry, SRGBColorSpace } from "three"
import { randomSequence } from "../city/shapes"
import type { Furniture } from "../types"
import { footprint } from "./furniture"
import { blend, ink, linen } from "./materials"

function boards(ctx: CanvasRenderingContext2D) {
  const random = randomSequence(511)
  ctx.fillStyle = "#b57a57"
  ctx.fillRect(-6, -5, 12, 10)
  for (let i = 0; i < 25; i++) {
    for (let j = -4; j <= 4; j++) {
      const x = j * 2.13 + i % 3 * 0.71, z = i * 0.4 - 5
      ctx.fillStyle = ["#dbad82", "#d7a980", "#e3b990", "#e7bd93"][Math.floor(random() * 4)]
      ctx.fillRect(x, z, 2.114, 0.387)
      ctx.fillStyle = "#ffdfb78a"
      ctx.fillRect(x, z, 2.114, 0.017)
      for (let k = 0; k < 6; k++) {
        ctx.fillStyle = k % 2 ? "#61290710" : "#fffcd61c"
        ctx.fillRect(x + random(), z + 0.352 * random(), random(), 0.016)
      }
    }
  }
  for (const edge of [-1, 1]) {
    const glow = ctx.createLinearGradient(edge * 6, 0, edge * 5, 0)
    glow.addColorStop(0, "#4f1b064f")
    glow.addColorStop(1, "#89503100")
    ctx.fillStyle = glow
    ctx.fillRect(edge === 1 ? 5 : -6, -5, 1, 10)
  }
  const tint = ctx.createLinearGradient(0, -5, 0, -3.6)
  tint.addColorStop(0, "#4c21145f")
  tint.addColorStop(1, "#67340e00")
  ctx.fillStyle = tint
  ctx.fillRect(-6, -5, 12, 1.4)
  ctx.fillStyle = "#fff0af5f"
  for (let i = 0; i < 4; i++) {
    ctx.save()
    ctx.translate(-5.13, -2.55 + i * 1.66)
    ctx.transform(1, -0.35, 0, 1, 0, 0)
    ctx.fillRect(0, 0, 4.21, 1.49)
    ctx.restore()
  }
}

function rug(ctx: CanvasRenderingContext2D, accent: string) {
  ctx.fillStyle = "#6a341f47"
  ctx.fillRect(-2.2, -1.79, 4.55, 3.73)
  ctx.fillStyle = linen
  for (let i = 0; i < 40; i++) ctx.fillRect(i * 0.11 - 2.17, -1.85, 0.065, 3.7)
  ctx.fillStyle = blend(accent, ink, 0.31)
  ctx.fillRect(-2.25, -1.73, 4.5, 3.46)
  ctx.strokeStyle = linen
  ctx.lineWidth = 0.047
  ctx.strokeRect(-2.11, -1.59, 4.22, 3.18)
  ctx.lineWidth = 0.015
  ctx.strokeRect(-2.01, -1.49, 4.02, 2.98)
  for (let i = -2; i <= 2; i++) {
    for (let j = -1; j <= 1; j++) {
      ctx.save()
      ctx.translate(i * 0.76, j * 0.84)
      ctx.rotate(Math.PI / 4)
      ctx.fillStyle = (i + j) % 2 ? blend(accent, linen, 0.31) : "#ffddaa"
      ctx.fillRect(-0.22, -0.22, 0.44, 0.44)
      ctx.fillStyle = accent
      ctx.fillRect(-0.115, -0.115, 0.23, 0.23)
      ctx.restore()
    }
  }
}

export function floor(root: Group, accent: string) {
  const canvas = document.createElement("canvas")
  canvas.width = 960
  canvas.height = 800
  const ctx = canvas.getContext("2d", { alpha: false })
  if (!ctx) throw new Error("Unable to draw studio floor")
  ctx.scale(80, 80)
  ctx.translate(6, 5)
  const wood = document.createElement("canvas")
  wood.width = canvas.width
  wood.height = canvas.height
  const plank = wood.getContext("2d", { alpha: false })
  if (!plank) throw new Error("Unable to paint floorboards")
  plank.setTransform(ctx.getTransform())
  boards(plank)
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 4
  const mesh = new Mesh(new PlaneGeometry(12, 10), new MeshLambertMaterial({ map }))
  mesh.name = "Studio floor"
  mesh.rotation.x = -Math.PI / 2
  root.add(mesh)
  return {
    draw(items: Furniture[]) {
      ctx.drawImage(wood, -6, -5, 12, 10)
      for (const item of items) {
        if (item.kind !== "rug") continue
        ctx.save()
        ctx.translate(item.x, item.z)
        ctx.rotate(item.turn * Math.PI / 2)
        ctx.scale(item.scale ?? 1, item.scale ?? 1)
        rug(ctx, item.color ?? accent)
        ctx.restore()
      }
      for (const item of items) {
        if (item.kind === "rug") continue
        const { x, z, w, d } = footprint(item)
        ctx.fillStyle = "#3d261b34"
        ctx.fillRect(x - w / 2 - 0.05, z - d / 2 - 0.087, w + 0.28, d + 0.14)
        ctx.fillStyle = "#43270d32"
        ctx.fillRect(x - w / 2, z - d / 2, w, d)
      }
      map.needsUpdate = true
    },
    dispose() {
      mesh.geometry.dispose()
      mesh.material.dispose()
      map.dispose()
    },
  }
}
