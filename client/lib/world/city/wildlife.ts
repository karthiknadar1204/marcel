import {
  Color, Group, IcosahedronGeometry, InstancedMesh, Matrix4,
  MeshLambertMaterial, Object3D,
} from "three"

const flocks = [
  { x: -27, y: 9, z: 81, rx: 32, rz: 10, speed: 0.22 },
  { x: 36, y: 7, z: 85, rx: 29, rz: 12, speed: -0.25 },
  { x: -50, y: 13, z: -68, rx: 27, rz: 17, speed: 0.25 },
  { x: 0, y: 12, z: -24, rx: 36, rz: 25, speed: 0.13 },
]

const parts = [
  "#f9f6ea", "#ffcc59", "#fffdf3", "#e0ded4", "#34455b", "#fffdf3", "#e0ded4", "#34455b",
]

export function wildlife(root: Group) {
  const flockSize = 4
  const count = flocks.length * flockSize
  const gulls = new InstancedMesh(new IcosahedronGeometry(0.5), new MeshLambertMaterial(), count * parts.length)
  gulls.name = "Harbor gulls"
  for (let i = 0; i < count; i++) {
    parts.forEach((color, j) => gulls.setColorAt(i * parts.length + j, new Color(color)))
  }
  gulls.frustumCulled = false
  root.add(gulls)

  const bird = new Object3D()
  const piece = new Object3D()
  const transform = new Matrix4()
  function place(index: number, x: number, y: number, z: number, w: number, h: number, d: number, roll: number) {
    piece.position.set(x, y, z)
    piece.rotation.z = roll
    piece.scale.set(w, h, d)
    piece.updateMatrix()
    gulls.setMatrixAt(index, transform.multiplyMatrices(bird.matrix, piece.matrix))
  }

  function update(seconds: number) {
    let index = 0
    for (let i = 0; i < flocks.length; i++) {
      const {x, y, z, rx, rz, speed} = flocks[i]
      for (let j = 0; j < flockSize; j++) {
        const a = i * 3.5 + speed * seconds - j * 0.13
        const c = Math.cos(a), s = Math.sin(a)
        const px = rx + 1.41 * j, pz = rz + j * 0.88
        bird.position.set(x + px * c, y + j * 0.77 + Math.cos(2 * a + j), z + pz * s)
        bird.rotation.set(-0.03, Math.atan2(-px * s * speed, pz * c * speed), -0.21 * Math.sin(a), "YXZ")
        bird.updateMatrix()
        place(index++, 0, 0, 0, 0.29, 0.25, 0.88, 0)
        place(index++, 0, 0.015, 0.39, 0.13, 0.13, 0.31, 0)
        const flap = Math.sin(8.1 * seconds + 2 * j) * Math.max(0, Math.sin(seconds * 1.59 - i * 3.82))
        const angle = 0.32 + 0.68 * flap
        for (let s = -1; s <= 1; s += 2) {
          const dx = s * Math.cos(angle) * 0.52, dy = Math.sin(angle) * 0.52
          const tip = angle - 0.53
          const ex = s * Math.cos(tip), ey = Math.sin(tip)
          place(index++, dx * 0.5, dy * 0.5, 0, 0.76, 0.13, 0.42, s * angle)
          place(index++, dx + ex * 0.16, dy + ey * 0.16, -0.035, 0.63, 0.11, 0.37, s * tip)
          place(index++, dx + ex * 0.43, dy + ey * 0.43, -0.12, 0.34, 0.08, 0.19, s * tip)
        }
      }
    }
    gulls.instanceMatrix.needsUpdate = true
  }
  update(0)
  return {
    update,
    dispose() {
      gulls.dispose()
      gulls.geometry.dispose()
      gulls.material.dispose()
    },
  }
}
