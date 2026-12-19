import { Group, type Scene } from "three"
import type { Studio, Obstacle, Furniture } from "../types"
import { display } from "./display"
import { exhibits } from "./exhibits"
import { floor } from "./floor"
import { defaultFurniture, footprint } from "./furniture"
import { furnishing } from "./objects"
import { room } from "./room"

export { defaultFurniture, furnitureOptions, footprint } from "./furniture"

export function createInterior(scene: Scene | Group, studio: Studio) {
  const root = new Group()
  root.name = studio.name
  const shell = room(root, studio.slot, studio.color)
  const boards = floor(root, studio.color)
  const project = display(root, studio)
  const models = furnishing(root, studio.color, project.screens)
  const pins = exhibits(root, models.models, project.panel)
  const obstacles: Obstacle[] = []
  function layout(items: Furniture[]) {
    project.arrange(items)
    models.arrange(items)
    pins.arrange(items)
    boards.draw(items)
    obstacles.length = 0
    for (const item of items) if (item.kind !== "rug") obstacles.push(footprint(item))
  }
  layout(studio.furniture ?? defaultFurniture)
  scene.add(root)
  return {
    root,
    obstacles,
    targetDisplay: pins.targetDisplay,
    models: models.models,
    layout,
    update: shell.update,
    dispose() {
      scene.remove(root)
      project.dispose()
      pins.dispose()
      models.dispose()
      boards.dispose()
      shell.dispose()
    },
  }
}
