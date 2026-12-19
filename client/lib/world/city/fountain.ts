import {
  Group, InstancedMesh, IcosahedronGeometry, Mesh, MeshLambertMaterial, Object3D, TorusGeometry,
} from "three"
import type { Ground } from "./ground"
import type { Obstacle } from "../types"
import { Batch, type Shapes } from "./shapes"

const porcelain = "#fffaf2"
const bronze = "#d69d64"
const copper = "#a96d55"
const tile = "#508881"
const foam = "#ccf8f5"
const tau = Math.PI * 2

export function fountain(parent: Group, shapes: Shapes, ground: Ground, obstacles: Obstacle[]) {
  const stone = new Batch()
  ground.shade(0.36, -0.31, 3.33, 3.31)
  obstacles.push({ x: 0, z: 0, w: 5.93, d: 3.37 }, { x: 0, z: 0, w: 3.37, d: 5.93 })
  stone.column(0, 0.14, 0, 6.21, 0.27, "#d2b497")
  stone.column(0, 0.27, 0, 6.04, 0.12, tile)
  stone.column(0, 0.355, 0, 6.13, 0.14, porcelain)
  stone.column(0, 0.424, 0, 5.45, 0.05, "#7ed1ca")
  stone.column(0, 0.47, 0, 1.75, 0.05, "#57b4bb")
  stone.shape("taper", 0, 0.71, 0, 1.24, 0.64, 1.24, tile)
  stone.column(0, 0.98, 0, 1.09, 0.14, bronze)
  stone.shape("taper", 0, 1.19, 0, 2.4, 0.42, 2.4, porcelain, 0, Math.PI)
  stone.column(0, 1.43, 0, 2.48, 0.09, bronze)
  stone.column(0, 1.47, 0, 2.34, 0.06, "#6fc9c6")
  stone.shape("taper", 0, 1.72, 0, 0.99, 0.49, 0.99, tile)
  stone.column(0, 1.98, 0, 0.78, 0.12, bronze)
  for (let i = 0; i < 10; i++) {
    const angle = i * tau / 10
    const x = Math.sin(angle), z = Math.cos(angle)
    stone.column(x * 2.11, 0.462, z * 2.11, 0.56, 0.02, "#8de8e2")
    stone.column(x * 2.11, 0.482, z * 2.11, 0.38, 0.022, foam)
    stone.column(x * 1.15, 1.422, z * 1.15, 0.156, 0.157, copper)
  }
  stone.finish(shapes, parent)

  const sculpture = new Group()
  sculpture.position.y = 2.77
  sculpture.scale.setScalar(0.68)
  const metal = new MeshLambertMaterial({ color: "#e3ae6a", flatShading: true })
  const halo = new Mesh(new TorusGeometry(1.1, 0.057, 6, 40), metal)
  const orbit = new Mesh(new TorusGeometry(1.15, 0.035, 6, 40), metal)
  orbit.rotation.y = Math.PI / 2
  const mark = new Batch()
  for (const side of [-1, 1]) {
    mark.beam([0.68 * side, -0.5, 0], [0.48 * side, 0.52, 0], 0.25, 0.32, "#e1a158")
    mark.beam([0.51 * side, 0.49, 0], [0, -0.19, 0], 0.24, 0.31, "#dea460")
  }
  mark.finish(shapes, sculpture)
  sculpture.add(halo, orbit)
  parent.add(sculpture)

  const drops = new InstancedMesh(
    new IcosahedronGeometry(1), new MeshLambertMaterial({color: foam}), 90,
  )
  const drop = new Object3D()
  parent.add(drops)
  function update(seconds: number) {
    sculpture.rotation.y = Math.sin(seconds * 0.5) * 0.4
    sculpture.position.y = 2.77 + 0.046 * Math.sin(seconds * 2.1)
    orbit.rotation.set(seconds * 0.47, Math.PI / 2, -seconds * 0.31)
    for (let i = 0; i < 10; i++) {
      const x = Math.sin(tau * i / 10), z = Math.cos(tau * i / 10)
      for (let j = 0; j < 9; j++) {
        const t = ((seconds * 1.34 + j / 9) % 1)
        const r = 1.14 + t * 1.01
        drop.position.set(r * x, 1.44 + 1.45 * t - 2.47 * t * t, r * z)
        const size = 0.086 - 0.027 * t
        drop.scale.set(size, size + t * 0.12, size)
        drop.updateMatrix()
        drops.setMatrixAt(i * 9 + j, drop.matrix)
      }
    }
    drops.instanceMatrix.needsUpdate = true
  }
  update(0)
  return {
    update,
    dispose() {
      drops.dispose()
      drops.geometry.dispose()
      drops.material.dispose()
      halo.geometry.dispose()
      orbit.geometry.dispose()
      metal.dispose()
    },
  }
}
