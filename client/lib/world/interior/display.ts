import {
  BufferGeometry, CanvasTexture, Float32BufferAttribute, Group, Mesh,
  MeshBasicMaterial, PlaneGeometry, SRGBColorSpace,
} from "three"
import { studioLogo } from "../identity"
import type { Furniture, Studio } from "../types"
import { frameFor } from "./artwork"
import { address, atlas, hero, paintLogo, paintSlide, paintWall, screenTile, title } from "./placards"
import { screenLimit, screenSlides, studioStory } from "./story"

const { width, height } = atlas

function screenFace(material: MeshBasicMaterial, index: number) {
  const frame = frameFor("screen")!
  const geometry = new PlaneGeometry(frame.w, frame.h)
  const uv = geometry.getAttribute("uv")
  const [x, y, w, h] = screenTile(index)
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (x + uv.getX(i) * w) / width, 1 - (y + (1 - uv.getY(i)) * h) / height)
  }
  const mesh = new Mesh(geometry, material)
  mesh.position.set(0, frame.y, frame.z)
  mesh.name = "Project screen"
  return mesh
}

function placards() {
  const geometry = new BufferGeometry()
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  function add(x: number, y: number, w: number, h: number, sx: number, sy: number, sw: number, sh: number) {
    const i = positions.length / 3
    const z = -4.745
    positions.push(
      x - w / 2, y - h / 2, z, x + w / 2, y - h / 2, z,
      x + w / 2, y + h / 2, z, x - w / 2, y + h / 2, z,
    )
    const left = sx / width, right = (sx + sw) / width
    const top = 1 - sy / height, bottom = 1 - (sy + sh) / height
    uvs.push(left, bottom, right, bottom, right, top, left, top)
    indices.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }
  add(0, 4.11, 9.54, 1.31, ...title)
  add(0, 1.87, 5.6, 2.92, ...hero)
  add(4.57, 1.83, 1.25, 2.22, ...address)
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3))
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  return geometry
}

export function display(root: Group, studio: Studio) {
  const canvas = document.createElement("canvas")
  canvas.width = width * 2
  canvas.height = height * 2
  const ctx = canvas.getContext("2d", { alpha: false })
  if (!ctx) throw new Error("Unable to draw the project display")
  ctx.scale(2, 2)
  const story = studioStory(studio)
  paintWall(ctx, studio, story)
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 4
  const panel = new Mesh(placards(), new MeshBasicMaterial({ map }))
  const screens = Array.from({ length: screenLimit }, (_, i) => screenFace(panel.material, i))
  let signature = ""
  panel.name = "Project display"
  root.add(panel)
  const source = studioLogo(studio)
  const image = new Image()
  if (source) {
    image.decoding = "async"
    image.onload = () => {
      paintLogo(ctx, image)
      map.needsUpdate = true
    }
    image.src = source
  }
  return {
    panel,
    screens,
    arrange(items: Furniture[]) {
      const slides = screenSlides(story, items)
      const next = JSON.stringify(slides)
      if (next === signature) return
      signature = next
      slides.forEach((slide, index) => paintSlide(ctx, index, slide, studio.color))
      map.needsUpdate = true
    },
    dispose() {
      image.onload = null
      for (const screen of screens) screen.geometry.dispose()
      panel.geometry.dispose()
      panel.material.dispose()
      map.dispose()
    },
  }
}
