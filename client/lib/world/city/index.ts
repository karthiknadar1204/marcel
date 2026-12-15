import { Group, type Scene, type Vector3 } from "three"
import type { Studio, Obstacle } from "../types"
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
  root.add(ground.mesh, signs.mesh)
  buildStreets(root, shapes, ground)
  promenade(root, shapes, ground, obstacles)
  const coast = harbor(root, shapes, ground, obstacles)
  const fair = fairground(root, shapes, ground, obstacles)
  const terminal = airport(root, shapes, obstacles)
  const gulls = wildlife(root)
  const plaza = fountain(root, shapes, ground, obstacles)
  signs.refresh(studios)
  scene.add(root)

  return {
    obstacles,
    update(elapsed: number, _dt: number, position: Vector3) {
      coast.update(elapsed)
      fair.update(elapsed)
      terminal.update(elapsed)
      gulls.update(elapsed)
      if (position.lengthSq() < 4900) plaza.update(elapsed)
    },
    setStudios(next: Studio[]) {
      signs.refresh(next)
    },
    dispose() {
      scene.remove(root)
      gulls.dispose()
      fair.dispose()
      terminal.dispose()
      plaza.dispose()
      coast.dispose()
      signs.dispose()
      ground.dispose()
      shapes.dispose()
    },
  }
}
