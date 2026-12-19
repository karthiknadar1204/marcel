import { Group, type Scene, type Vector3 } from "three"
import type { Studio, Obstacle } from "../types"
import { avenues } from "./avenues"
import { districts } from "./regions"
import { airport } from "./airport"
import { fountain } from "./fountain"
import { promenade } from "./promenade"
import { harbor } from "./harbor"
import { fairground } from "./fairground"
import { wildlife } from "./wildlife"
import { portGround } from "./ground"
import { Shapes } from "./shapes"
import { Signs } from "./signs"
import { buildStreets } from "./studios"

export function createCity(scene: Scene, studios: Studio[]) {
  const root = new Group()
  root.name = "Port Marcel"
  const shapes = new Shapes()
  const obstacles: Obstacle[] = []
  const ground = portGround(2048)
  const signs = new Signs()
  const port = new Group()
  const airfield = new Group()
  root.add(port, airfield)
  port.add(ground.mesh)
  root.add(signs.mesh)
  const streets = buildStreets(root, shapes, ground)
  promenade(port, shapes, ground, obstacles)
  const coast = harbor(root, port, shapes, ground, obstacles)
  const fair = fairground(port, shapes, ground, obstacles)
  const terminal = airport(airfield, shapes, obstacles)
  const gulls = wildlife(port)
  const plaza = fountain(port, shapes, ground, obstacles)
  const lanes = avenues(root, shapes, obstacles)
  const region = districts(root, shapes, obstacles)
  signs.refresh(studios, undefined)
  streets.refresh(studios, undefined)
  scene.add(root)

  return {
    obstacles,
    update(elapsed: number, _dt: number, position: Vector3) {
      const radius = (scene.fog && "far" in scene.fog ? scene.fog.far : 240) + 28
      port.visible = Math.max(Math.abs(position.x), Math.abs(position.z)) < radius + 73
      airfield.visible = Math.abs(position.x - 146) < radius + 78 && Math.abs(position.z) < radius + 91
      signs.update(elapsed, position)
      streets.update(position, radius)
      lanes.update(position, radius)
      region.update(position, radius, elapsed)
      coast.update(elapsed)
      fair.update(elapsed)
      terminal.update(elapsed)
      gulls.update(elapsed)
      if (position.lengthSq() < 4900) plaza.update(elapsed)
    },
    setStudios(next: Studio[], visiting?: number) {
      signs.refresh(next, visiting)
      streets.refresh(next, visiting)
    },
    dispose() {
      scene.remove(root)
      lanes.dispose()
      region.dispose()
      gulls.dispose()
      fair.dispose()
      terminal.dispose()
      plaza.dispose()
      coast.dispose()
      streets.dispose()
      signs.dispose()
      ground.dispose()
      shapes.dispose()
    },
  }
}
