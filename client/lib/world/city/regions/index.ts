import type { Group, Vector3 } from "three"
import { bridges, downtown, inside, regions } from "../../region"
import type { Obstacle } from "../../types"
import { Wayfinding } from "../airport/signs"
import type { Shapes } from "../shapes"
import { skyline } from "./downtown"
import { viaduct } from "./roads"
import { Site } from "./site"

export function districts(root: Group, shapes: Shapes, obstacles: Obstacle[]) {
  const signs = new Wayfinding(28)
  const sites = regions.map(area => new Site(area, signs, obstacles, shapes))
  for (const site of sites) {
    if (site.area === downtown) skyline(site)
    site.finish()
    root.add(site.root)
  }
  const links = bridges.map((span, index) => {
    const road = viaduct(shapes, span, index, signs)
    root.add(road)
    return road
  })
  const boards = signs.finish()
  root.add(boards.mesh)
  return {
    update(position: Vector3, radius: number) {
      const { x, z } = position
      for (const site of sites) site.root.visible = inside(site.area, x, z, -radius)
      for (let i = 0; i < bridges.length; i++) links[i].visible = inside(bridges[i], x, z, -radius)
    },
    dispose() {
      for (const site of sites) site.ground.dispose()
      boards.dispose()
    },
  }
}
