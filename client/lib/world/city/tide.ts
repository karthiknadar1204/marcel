import { Color, Group, OctahedronGeometry, InstancedMesh, Matrix4, MeshLambertMaterial, Object3D } from "three"
import { randomSequence } from "./shapes"

const tau = 2 * Math.PI

export function tide(root: Group) {
  const random = randomSequence(762)
  const sparkles = Array.from({ length: 775 }, (_, i) => {
    const a = tau * random()
    const east = i >= 510
    const width = east ? 55 : 71, depth = east ? 92 : 71
    const spread = random()
    const d = 1 / Math.max(Math.abs(Math.sin(a)) / (width + (east ? 26 : 35) * spread),
      Math.abs(Math.cos(a)) / (depth + (east ? 13 : 35) * spread))
    return {
      x: (east ? 168 : 0) + d * Math.sin(a), z: d * Math.cos(a),
      width: 0.55 + 1.68 * random(), phase: 2 + random() * 4.3,
      color: i % 4 === 0 ? "#c3f5ee" : "#7ed4da",
    }
  })
  const schools = [[-30, 80], [38, 78], [2, 89], [-79, 21], [84, -27], [22, -89], [232, 51], [106, -63], [129, 98]]
  const fishPerSchool = 6
  const total = sparkles.length + 3 * schools.length * fishPerSchool
  const water = new InstancedMesh(new OctahedronGeometry(0.5), new MeshLambertMaterial(), total)
  water.name = "Sun glints and shoals"
  water.frustumCulled = false
  const matrix = new Matrix4()
  const fish = new Object3D()
  const part = new Object3D()
  for (let i = 0; i < total; i++) {
    water.setColorAt(i, new Color(i < sparkles.length ? sparkles[i].color : "#368e9d"))
  }
  root.add(water)

  function update(time: number) {
    for (let i = 0; i < sparkles.length; i++) {
      const { x, z, width, phase } = sparkles[i]
      const size = 0.51 + 0.49 * Math.sin(time * phase + i)
      matrix.makeScale(size * width, 0.012, size * 0.21)
      matrix.setPosition(x + 0.38 * Math.cos(time + i), -0.24, z)
      water.setMatrixAt(i, matrix)
    }
    let index = sparkles.length
    for (const [x, z] of schools) {
      for (let i = 0; i < fishPerSchool; i++) {
        const a = 0.49 * time + i * 0.28
        const span = 5 - (i % 3) * 0.53
        fish.position.set(x + span * Math.cos(a), -0.26, z + span * Math.sin(a))
        fish.rotation.y = -a
        fish.updateMatrix()
        part.position.set(0, 0, 0)
        part.rotation.y = 0
        part.scale.set(0.35, 0.026, 0.97)
        part.updateMatrix()
        water.setMatrixAt(index++, matrix.multiplyMatrices(fish.matrix, part.matrix))
        for (let s = -1; s <= 1; s += 2) {
          part.position.set(0.061 * s + Math.sin(time * 10 + i) * 0.06, 0, -0.38)
          part.rotation.y = -s * 0.61
          part.scale.set(0.13, 0.021, 0.36)
          part.updateMatrix()
          water.setMatrixAt(index++, matrix.multiplyMatrices(fish.matrix, part.matrix))
        }
      }
    }
    water.instanceMatrix.needsUpdate = true
  }
  update(0)
  return {
    update,
    dispose() {
      water.dispose()
      water.geometry.dispose()
      water.material.dispose()
    },
  }
}
