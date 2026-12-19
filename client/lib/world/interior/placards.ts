import type { Studio } from "../types"
import { blend } from "./materials"
import { studioStory } from "./story"

type Canvas = CanvasRenderingContext2D
type Story = ReturnType<typeof studioStory>

export const atlas = { width: 512, height: 336 }
export const title = [4, 4, 504, 66] as const
export const hero = [4, 76, 320, 166] as const
export const address = [330, 76, 94, 166] as const

export function screenTile(index: number) {
  return [4 + index * 170, 246, 164, 86] as const
}

function label(ctx: Canvas, text: string, x: number, y: number, width: number) {
  if (ctx.measureText(text).width <= width) return ctx.fillText(text, x, y)
  const letters = Array.from(text)
  let low = 0, high = letters.length
  while (low < high) {
    const mid = Math.ceil((low + high) / 2)
    if (ctx.measureText(letters.slice(0, mid).join("") + "…").width <= width) low = mid
    else high = mid - 1
  }
  ctx.fillText(letters.slice(0, low).join("").trimEnd() + "…", x, y)
}

function paragraph(ctx: Canvas, text: string, x: number, cy: number, width: number, sizes: number[]) {
  const words = text.split(/\s+/)
  for (const size of sizes) {
    ctx.font = "bold " + size + "px system-ui"
    const lines: string[] = []
    let line = ""
    for (const word of words) {
      const candidate = line ? line + " " + word : word
      if (line && ctx.measureText(candidate).width > width) {
        lines.push(line)
        line = word
      } else line = candidate
    }
    lines.push(line)
    if (lines.length > 3 && size !== sizes.at(-1)) continue
    if (lines.length > 3) lines.splice(2, lines.length, lines.slice(2).join(" "))
    lines.forEach((content, i) => label(ctx, content, x, cy + (i - (lines.length - 1) / 2) * size * 1.16, width))
    break
  }
}

export function paintLogo(ctx: Canvas, image: HTMLImageElement) {
  const size = 44 / Math.max(image.naturalWidth, image.naturalHeight)
  const width = image.naturalWidth * size
  const height = image.naturalHeight * size
  ctx.drawImage(image, title[0] + 36 - width / 2, title[1] + 33 - height / 2, width, height)
}

export function paintWall(ctx: Canvas, studio: Studio, story: Story) {
  const { color } = studio
  const paper = "#fffdf4"
  const dark = blend(color, "#0c1826", 0.93)
  const light = blend(color, paper, 0.68)
  ctx.textBaseline = "middle"
  ctx.fillStyle = dark
  ctx.fillRect(0, 0, atlas.width, atlas.height)
  ctx.fillStyle = paper
  ctx.fillRect(...title)
  ctx.fillRect(...address)
  ctx.fillStyle = dark
  ctx.font = "bold 29px system-ui"
  label(ctx, studio.name, 79, 28, 324)
  ctx.font = "600 14px system-ui"
  label(ctx, story.maker ? "By " + story.maker : story.category, 80, 55, 324)
  ctx.save()
  ctx.textAlign = "center"
  ctx.font = "bold 12px system-ui"
  ctx.fillText("STUDIO", 461, 20)
  ctx.font = "bold 30px system-ui"
  ctx.fillText(String(studio.slot + 1).padStart(2, "0"), 461, 46, 75)
  ctx.restore()

  ctx.save()
  ctx.translate(hero[0], hero[1])
  const wash = ctx.createLinearGradient(0, 155, 300, 0)
  wash.addColorStop(0, dark)
  wash.addColorStop(1, blend(color, dark, 0.8))
  ctx.fillStyle = wash
  ctx.fillRect(0, 0, hero[2], hero[3])
  ctx.fillStyle = light
  ctx.font = "bold 14px system-ui"
  label(ctx, story.tags || story.category, 16, 20, 286)
  ctx.fillStyle = paper
  paragraph(ctx, story.pitch, 16, 79, 288, [24, 21, 18])
  ctx.fillStyle = "#ffffff44"
  ctx.fillRect(16, 130, 288, 1)
  ctx.fillStyle = paper
  ctx.font = "600 14px system-ui"
  label(ctx, story.footer, 16, 148, 260)
  ctx.font = "bold 20px system-ui"
  ctx.fillText("→", 285, 147)
  ctx.restore()

  ctx.save()
  ctx.translate(address[0], address[1])
  ctx.beginPath()
  ctx.rect(0, 0, 94, 166)
  ctx.clip()
  ctx.fillStyle = "#ffb64a"
  ctx.beginPath()
  ctx.arc(60, 35, 22, 0, Math.PI * 2)
  ctx.fill()
  for (let i = 0; i < 5; i++) {
    ctx.beginPath()
    ctx.fillStyle = [light, color, dark, paper, "#ffc577"][i]
    ctx.arc(47 + Math.sin(studio.slot + i) * 18, 152 + i * 7, 72 - i * 9, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

export function paintSlide(ctx: Canvas, index: number, slide: Story["slides"][number], color: string) {
  const [x, y, w, h] = screenTile(index)
  const dark = blend(color, "#142537", 0.94)
  const light = blend(color, "#ffedd7", 0.85)
  ctx.fillStyle = index % 2 ? light : dark
  ctx.fillRect(x, y, w, h)
  ctx.fillStyle = index % 2 ? dark : light
  ctx.font = "bold 11px system-ui"
  label(ctx, slide.title, x + 10, y + 14, w - 20)
  paragraph(ctx, slide.text, x + 10, y + 52, w - 20, [16, 14, 12])
}
