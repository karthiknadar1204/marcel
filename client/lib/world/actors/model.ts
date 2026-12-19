import {
  Bone, BoxGeometry, BufferGeometry, Color, CylinderGeometry, Euler, Float32BufferAttribute,
  Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, Quaternion, Skeleton, SkinnedMesh,
  Sphere, SphereGeometry, TorusGeometry, Uint8BufferAttribute, Vector3,
} from 'three'

export type Triple = [number, number, number]
type Paint = Color | string
type Section = [height: number, width: number, length: number, center: number]
type Station = [z: number, width: number, height: number, y: number]

const torus = new TorusGeometry(1, 0.112, 6, 18)
const box = new BoxGeometry()
const ball = new SphereGeometry(0.5, 9, 6)
const cylinder = new CylinderGeometry(0.5, 0.5, 1, 14)
const chamfer = [[0.74, 1], [1, 0.74], [1, -0.74], [0.74, -1], [-0.74, -1], [-1, -0.74], [-1, 0.74], [-0.74, 1]]
const ellipse = Array.from({ length: 12 }, (_, index) => {
  const angle = index * Math.PI / 6
  return [Math.cos(angle), -Math.sin(angle)]
})
const bevel = shell([
  [-0.5, 0.76, 0.76, 0], [-0.38, 1, 1, 0], [0.38, 1, 1, 0], [0.5, 0.76, 0.76, 0],
], chamfer)

export function shade(paint: Paint, brightness: number) {
  return new Color(paint).multiplyScalar(brightness)
}

function shell(sections: Section[], edge: number[][]) {
  const count = edge.length
  const points: number[] = []
  const indices: number[] = []
  for (const [y, width, depth, center] of sections) {
    const start = points.length / 3
    for (const [x, z] of edge) points.push(x * width / 2, y, center + z * depth / 2)
    if (start === 0) continue
    for (let i = 0; i < count; i++) {
      const a = start + i
      const b = start + (i + 1) % count
      indices.push(a - count, b - count, a, b - count, b, a)
    }
  }
  const top = (sections.length - 1) * count
  for (let i = 1; i < count - 1; i++) indices.push(0, i + 1, i, top, top + i, top + i + 1)
  return new BufferGeometry().setAttribute('position', new Float32BufferAttribute(points, 3)).setIndex(indices)
}

class Parts {
  bones: Bone[] = []
  positions: number[] = []
  colors: number[] = []
  indices: number[] = []
  joints: number[] = []
  weights: number[] = []
}

export class Part extends Bone {
  private readonly origin: Vector3
  private readonly index: number

  constructor(private readonly parts: Parts, parent: Part | null, point: Triple) {
    super()
    this.position.set(...point)
    this.origin = this.position.clone()
    if (parent) {
      parent.add(this)
      this.origin.add(parent.origin)
    }
    this.index = parts.bones.push(this) - 1
  }

  joint(...position: Triple) {
    return new Part(this.parts, this, position)
  }

  private draw(shape: BufferGeometry, paint: Paint, position: Triple, size: Triple, rotation?: Triple) {
    const color = new Color(paint)
    const orientation = new Quaternion()
    if (rotation) orientation.setFromEuler(new Euler(...rotation))
    const matrix = new Matrix4().compose(new Vector3(...position).add(this.origin), orientation, new Vector3(...size))
    const { positions, colors, joints, weights, indices } = this.parts
    const start = positions.length / 3
    const attribute = shape.getAttribute('position')
    const vertex = new Vector3()

    for (let i = 0; i < attribute.count; i++) {
      vertex.fromBufferAttribute(attribute, i).applyMatrix4(matrix)
      positions.push(vertex.x, vertex.y, vertex.z)
      colors.push(color.r, color.g, color.b)
      joints.push(this.index, 0, 0, 0)
      weights.push(1, 0, 0, 0)
    }

    const faces = shape.getIndex()
    if (faces) for (let i = 0; i < faces.count; i++) indices.push(start + faces.getX(i))
  }

  rim(color: Paint, radius: number) {
    this.draw(torus, color, [0, 0, 0], [radius, radius, radius])
  }

  box(color: Paint, at: Triple, size: Triple, rotation?: Triple) {
    this.draw(box, color, at, size, rotation)
  }

  rounded(color: Paint, at: Triple, size: Triple, rotation?: Triple) {
    this.draw(bevel, color, at, size, rotation)
  }

  oval(color: Paint, at: Triple, size: Triple, rotation?: Triple) {
    this.draw(ball, color, at, size, rotation)
  }

  tube(color: Paint, at: Triple, size: Triple, rotation?: Triple) {
    this.draw(cylinder, color, at, size, rotation)
  }

  panel(color: Paint, a: Triple, b: Triple, c: Triple, d: Triple) {
    const vertices = [...a, ...b, ...c, ...d, ...d, ...c, ...b, ...a]
    const shape = new BufferGeometry()
      .setAttribute('position', new Float32BufferAttribute(vertices, 3))
      .setIndex([0, 1, 2, 0, 2, 3, 4, 5, 7, 5, 6, 7])
    this.draw(shape, color, [0, 0, 0], [1, 1, 1])
  }

  rod(color: Paint, diameter: number, from: Triple, to: Triple) {
    const start = new Vector3(...from)
    const direction = new Vector3(...to).sub(start)
    const center = start.addScaledVector(direction, 0.5)
    const length = direction.length()
    const rotation = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), direction.normalize())
    const { x, y, z } = new Euler().setFromQuaternion(rotation)
    this.tube(color, center.toArray(), [diameter, length, diameter], [x, y, z])
  }

  loft(color: Paint, stations: Station[]) {
    const sections: Section[] = stations.map(([z, width, height, y]) => [z, width, height, -y])
    this.draw(shell(sections, ellipse), color, [0, 0, 0], [1, 1, 1], [Math.PI / 2, 0, 0])
  }

  hull(color: Paint, sections: Section[], position?: Triple, rotation?: Triple) {
    this.draw(shell(sections, chamfer), color, position ?? [0, 0, 0], [1, 1, 1], rotation)
  }
}

export class Model {
  private readonly parts = new Parts()
  readonly body = new Part(this.parts, null, [0, 0, 0])

  build(radius: number) {
    const { bones, positions, colors, indices, joints, weights } = this.parts
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
    geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
    geometry.setAttribute('skinIndex', new Uint8BufferAttribute(joints, 4))
    geometry.setAttribute('skinWeight', new Float32BufferAttribute(weights, 4))
    geometry.setIndex(indices)
    geometry.computeVertexNormals()
    positions.length = colors.length = indices.length = joints.length = weights.length = 0

    const material = new MeshLambertMaterial({ vertexColors: true, flatShading: true })
    const mesh = new SkinnedMesh(geometry, material)
    mesh.boundingSphere = new Sphere(new Vector3(0, 0.65, 0), radius)
    mesh.add(this.body)
    mesh.bind(new Skeleton(bones))
    return {
      mesh,
      dispose() {
        mesh.removeFromParent()
        mesh.skeleton.dispose()
        geometry.dispose()
        material.dispose()
      },
    }
  }
}

export function shadow() {
  const points: number[] = [0, 0, 0]
  const colors: number[] = [1, 1, 1, 0.37]
  const triangles: number[] = []
  for (let i = 0; i < 24; i++) {
    const theta = i * Math.PI / 12
    points.push(Math.sin(theta), 0, Math.cos(theta))
    colors.push(1, 1, 1, 0)
    triangles.push(0, i + 1, (i + 1) % 24 + 1)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 4))
  geometry.setIndex(triangles)
  return new Mesh(geometry, new MeshBasicMaterial({
    color: '#211b2d', vertexColors: true, transparent: true, depthWrite: false,
  }))
}
