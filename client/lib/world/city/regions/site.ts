import { Group } from "three"
import { highways, inside } from "../../region"
import type { Obstacle } from "../../types"
import type { Wayfinding } from "../airport/signs"
import { Batch, type Shapes } from "../shapes"
import { palm } from "../promenade"
import { districtSurface, type Region } from "./roads"

export const iron = "#324760"
export const cream = "#fff4d9"
export const honey = "#e6a965"
export const glass = "#367994"
export const teal = "#218678"
export const coral = "#e5674b"

export function onRoad(x: number, z: number, clearance: number) {
  return highways.some(road => inside(road, x, z, -clearance))
}

export class Site {
  readonly root = new Group()
  readonly b = new Batch()
  readonly ground

  constructor(readonly area: Region, readonly signs: Wayfinding, readonly obstacles: Obstacle[], readonly shapes: Shapes) {
    this.ground = districtSurface(area)
    this.root.name = area.name
    this.root.add(this.ground.mesh)
    this.b.box(area.x, -0.59, area.z, area.w, 1.14, area.d, "#b69373")
  }

  block(x: number, z: number, w: number, d: number, h: number) {
    this.obstacles.push({ x, z, w, d, height: h })
    this.ground.cast(x, z, w, d, h)
  }

  palm(x: number, z: number, h: number) {
    palm(this.b, x, z, h)
    this.block(x, z, 0.48, 0.48, h)
    this.ground.shade(x + h * 0.55, z - h * 0.55, 2.54, 2.46)
  }

  streetlight(x: number, z: number, side: number) {
    this.b.box(x, 3, z, 0.17, 6, 0.17, iron)
    this.b.box(x, 0.39, z, 0.36, 0.8, 0.36, "#7d858d")
    this.b.box(x + side * 0.83, 5.89, z, 2.21, 0.22, 0.31, iron)
    this.b.shape("glow", x + side * 1.35, 5.7, z, 1.18, 0.16, 0.48, "#ffe99a")
    this.block(x, z, 0.2, 0.2, 5.9)
  }

  finish() {
    this.b.place(0, 0, 0, 0)
    this.b.finish(this.shapes, this.root)
  }
}
