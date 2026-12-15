import { Group } from "three"
import type { Obstacle } from "../../types"
import { Batch, type Shapes } from "../shapes"
import { airfield } from "./airfield"
import { bridge } from "./bridge"
import { Wayfinding } from "./signs"

export function airport(parent: Group, shapes: Shapes, obstacles: Obstacle[]) {
  const field = airfield()
  const signs = new Wayfinding()
  const root = new Group()
  root.name = "Airport"
  root.add(field.mesh)
  const b = new Batch()
  b.box(168, -0.5, 0, 107.99, 0.97, 181.99, "#ae957d")
  b.finish(shapes, root)
  bridge(root, shapes, signs, obstacles)
  const boards = signs.finish()
  root.add(boards.mesh)
  parent.add(root)
  return {
    dispose() {
      boards.dispose()
      field.dispose()
    },
  }
}
