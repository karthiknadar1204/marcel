import type { Group, Vector3 } from "three"
import { alpine, bridges, desert, downtown, inside, marina, northwest, regions, southwest } from "../../region"
import { lots } from "../../layout"
import type { Obstacle } from "../../types"
import { Wayfinding } from "../airport/signs"
import type { Shapes } from "../shapes"
import { resort, turbines } from "./alpine"
import { canyon } from "./canyon"
import { skyline } from "./downtown"
import { beachfront, sailRock } from "./marina"
import { viaduct } from "./roads"
import { Site } from "./site"

export function districts(root: Group, shapes: Shapes, obstacles: Obstacle[]) {
  const signs = new Wayfinding(28)
  const details = obstacles.filter(b => b.height !== undefined)
  const sites = regions.map(area => new Site(area, signs, obstacles, shapes))
  const rotors: Group[] = []
  for (const site of sites) {
    if (site.area === downtown) skyline(site)
    if (site.area === alpine) resort(site)
    if (site.area === desert) canyon(site)
    if (site.area === northwest) rotors.push(...turbines(site))
    if (site.area === marina) beachfront(site)
    if (site.area === southwest) sailRock(site)
    for (const lot of lots) {
      if (inside(site.area, lot.x, lot.z, 0)) site.ground.cast(lot.x, lot.z, 10, 10, 8)
    }
    for (const { x, z, w, d, height } of details) {
      if (!height || !inside(site.area, x, z, 0)) continue
      site.ground.cast(x, z, w, d, height)
    }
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
    update(position: Vector3, radius: number, time: number) {
      for (let i = 0; i < rotors.length; i++) rotors[i].rotation.z = time * 0.82 + i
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
