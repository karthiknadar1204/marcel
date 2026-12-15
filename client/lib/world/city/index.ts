import { Group, type Scene, type Vector3 } from "three"
import type { Studio, Obstacle } from "../types"
import { fountain } from "./fountain"
import { Ground } from "./ground"
import { Shapes } from "./shapes"
import { Signs } from "./signs"
import { buildStreets } from "./studios"

export function createCity(scene: Scene, studios: Studio[]) {
  const root = new Group()
  root.name = "Port Marcel"
  const shapes = new Shapes()
  const obstacles: Obstacle[] = []
  const ground = new Ground(2048)
  const signs = new Signs()
  root.add(ground.mesh, signs.mesh)
  buildStreets(root, shapes, ground)
  const plaza = fountain(root, shapes, ground, obstacles)
  signs.refresh(studios)
  scene.add(root)

  return {
    obstacles,
    update(elapsed: number, _dt: number, position: Vector3) {
      if (position.lengthSq() < 4900) plaza.update(elapsed)
    },
    setStudios(next: Studio[]) {
      signs.refresh(next)
    },
    dispose() {
      scene.remove(root)
      plaza.dispose()
      signs.dispose()
      ground.dispose()
      shapes.dispose()
    },
  }
}
