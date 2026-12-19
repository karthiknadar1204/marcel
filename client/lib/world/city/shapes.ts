import {
  BoxGeometry, Color, Float32BufferAttribute, CylinderGeometry, DodecahedronGeometry, Group, IcosahedronGeometry, MeshBasicMaterial,
  InstancedMesh, Matrix4, MeshLambertMaterial, Object3D, Quaternion, Vector3,
} from "three"

type Form = "box" | "post" | "rock" | "leaf" | "cone" | "taper" | "glow"
type Instance = { matrix: Matrix4; color: Color }
type Palette = Map<Form, Instance[]>
type Point = [number, number, number]

const up = new Vector3(0, 1, 0)

export class Shapes {
  private readonly forms = {
    box: new BoxGeometry(),
    glow: new BoxGeometry(),
    post: new CylinderGeometry(0.5, 0.5, 1, 10),
    taper: new CylinderGeometry(0.31, 0.5, 1, 8),
    cone: new CylinderGeometry(0, 0.5, 1, 8),
    rock: new DodecahedronGeometry(0.5),
    leaf: new IcosahedronGeometry(0.5),
  }
  private readonly glow = new MeshBasicMaterial()
  private readonly paint = new MeshLambertMaterial({ flatShading: true, vertexColors: true })
  private readonly instances = new Set<InstancedMesh>()

  constructor() {
    for (const geometry of Object.values(this.forms)) {
      if (geometry === this.forms.glow) continue
      const positions = geometry.getAttribute("position")
      const tint = new Float32BufferAttribute(new Float32Array(positions.count * 3), 3)
      for (let i = 0; i < positions.count; i++) {
        const shade = 0.5 - positions.getY(i)
        tint.setXYZ(i, 1 - 0.21 * shade, 1 - 0.17 * shade, 1 - 0.11 * shade)
      }
      geometry.setAttribute("color", tint)
    }
  }

  bake(group: Group, instances: Palette) {
    for (const [form, parts] of instances) {
      const mesh = new InstancedMesh(this.forms[form], form === "glow" ? this.glow : this.paint, parts.length)
      for (const [i, { matrix, color }] of parts.entries()) {
        mesh.setMatrixAt(i, matrix)
        mesh.setColorAt(i, color)
      }
      mesh.matrixAutoUpdate = false
      mesh.matrixWorldNeedsUpdate = true
      mesh.computeBoundingSphere()
      this.instances.add(mesh)
      group.add(mesh)
    }
  }

  dispose() {
    for (const mesh of this.instances) mesh.dispose()
    this.instances.clear()
    for (const geometry of Object.values(this.forms)) geometry.dispose()
    this.paint.dispose()
    this.glow.dispose()
  }
}

export class Batch {
  private readonly mold = new Object3D()
  private readonly basis = new Matrix4()
  private readonly parts: Palette

  constructor() {
    this.parts = new Map()
  }

  place(x: number, y: number, z: number, yaw: number) {
    this.basis.makeRotationY(yaw).setPosition(x, y, z)
  }

  placeScaled(x: number, y: number, z: number, yaw: number, scale: number) {
    this.place(x, y, z, yaw)
    if (scale !== 1) this.basis.scale(new Vector3(scale, scale, scale))
  }

  private add(form: Form, color: string) {
    this.mold.updateMatrix()
    const matrix = new Matrix4().multiplyMatrices(this.basis, this.mold.matrix)
    const instance = { matrix, color: new Color(color) }
    const entries = this.parts.get(form)
    if (entries) entries.push(instance)
    else this.parts.set(form, [instance])
  }

  shape(form: Form, x: number, y: number, z: number, w: number, h: number, d: number, color: string, yaw = 0, roll = 0, pitch = 0) {
    this.mold.position.set(x, y, z)
    this.mold.scale.set(w, h, d)
    this.mold.rotation.set(pitch, yaw, roll, "YXZ")
    this.add(form, color)
  }

  box(x: number, y: number, z: number, w: number, h: number, d: number, color: string, yaw = 0, roll = 0, pitch = 0) {
    this.shape("box", x, y, z, w, h, d, color, yaw, roll, pitch)
  }

  column(x: number, y: number, z: number, diameter: number, height: number, color: string) {
    this.shape("post", x, y, z, diameter, height, diameter, color)
  }

  beam(a: Point, b: Point, w: number, d: number, color: string) {
    const start = new Vector3(...a)
    const end = new Vector3(...b)
    const direction = end.clone().sub(start)
    this.mold.position.lerpVectors(start, end, 0.5)
    this.mold.scale.set(w, direction.length(), d)
    this.mold.quaternion.copy(new Quaternion().setFromUnitVectors(up, direction.normalize()))
    this.add("box", color)
  }

  append(batch: Batch, scale: number) {
    const transform = this.basis.clone().scale(new Vector3(scale, scale, scale))
    for (const [form, instances] of batch.parts) {
      const entries = this.parts.get(form) ?? []
      for (const instance of instances) {
        instance.matrix.premultiply(transform)
        entries.push(instance)
      }
      this.parts.set(form, entries)
    }
    batch.parts.clear()
  }

  finish(shapes: Shapes, parent: Group) {
    shapes.bake(parent, this.parts)
    this.parts.clear()
  }
}

export function randomSequence(seed: number) {
  let state = seed
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    return state / 4294967296
  }
}
