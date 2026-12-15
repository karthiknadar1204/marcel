import { CanvasTexture, Group, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace } from "three"
import type { Studio } from "../types"
import { blend, ink } from "./materials"

function presentation(ctx: CanvasRenderingContext2D, studio: Studio, image: HTMLImageElement | null) {
  const gradient = ctx.createLinearGradient(0, 0, 925, 510)
  gradient.addColorStop(0, blend(studio.color, "#08090b", 0.76))
  gradient.addColorStop(1, studio.color)
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 960, 540)
  if (image) {
    const scale = Math.max(960 / image.width, 540 / image.height)
    const w = image.width * scale, h = image.height * scale
    ctx.drawImage(image, (960 - w) / 2, (540 - h) / 2, w, h)
  } else {
    ctx.fillStyle = "#fff0bf"
    ctx.beginPath()
    ctx.arc(743, 141, 81, 0, Math.PI * 2)
    ctx.fill()
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = ["#fff2db56", "#ffd8ab75", "#ffc3ae8c", "#0928355c"][i]
      ctx.beginPath()
      for (let x = 0; x <= 960; x += 8) {
        ctx.lineTo(x, 197 + i * 57 + Math.sin(x / 149 - i * 1.6) * 53)
      }
      ctx.lineTo(960, 540)
      ctx.lineTo(0, 540)
      ctx.fill()
    }
  }
  const shade = ctx.createLinearGradient(0, 179, 0, 540)
  shade.addColorStop(0, "#08182600")
  shade.addColorStop(0.59, "#071823c8")
  shade.addColorStop(1, ink)
  ctx.fillStyle = shade
  ctx.fillRect(0, 179, 960, 361)
  ctx.fillStyle = "white"
  ctx.font = "bold 105px Arial, sans-serif"
  const title = Array.from(studio.name)
  ctx.fillText(title.length > 26 ? title.slice(0, 25).join("") + "…" : studio.name, 57, 397, 850)
  ctx.font = "500 43px Arial, sans-serif"
  ctx.fillStyle = "#fff9ec"
  ctx.fillText(new URL(studio.url).hostname, 60, 469, 835)
}

export function display(root: Group, studio: Studio) {
  const canvas = document.createElement("canvas")
  canvas.width = 960
  canvas.height = 540
  const ctx = canvas.getContext("2d", { alpha: false })
  if (!ctx) throw new Error("Unable to draw the project display")
  presentation(ctx, studio, null)
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  const panel = new Mesh(new PlaneGeometry(5.48, 3.08), new MeshBasicMaterial({ map }))
  panel.position.set(0, 2.48, -4.672)
  panel.name = "Project display"
  root.add(panel)
  const image = new Image()
  if (studio.banner?.startsWith("data:image/jpeg;base64,") || studio.banner?.startsWith("/api/world/studios/")) {
    image.onload = () => {
      presentation(ctx, studio, image)
      map.needsUpdate = true
    }
    image.src = studio.banner
  }
  return {
    panel,
    dispose() {
      image.onload = null
      panel.geometry.dispose()
      panel.material.dispose()
      map.dispose()
    },
  }
}
