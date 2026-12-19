import {
  BufferAttribute, BufferGeometry, DoubleSide, DynamicDrawUsage, Mesh, MeshBasicMaterial,
} from 'three'
import { swell } from '../stunts'
import type { Pose } from '../types'

const capacity = 32
const lifetime = 0.88
const interval = lifetime / (capacity - 1)

export function createWake() {
  const history = Array.from({ length: capacity }, () => ({ x: 0, z: 0, dx: 0, dz: 0, t: 0, power: 0 }))
  let samples = 0
  let head = 0
  let sampled = -Infinity
  const geometry = new BufferGeometry()
  const positions = new BufferAttribute(new Float32Array(capacity * 6 * 3), 3).setUsage(DynamicDrawUsage)
  const colors = new BufferAttribute(new Float32Array(capacity * 6 * 4), 4).setUsage(DynamicDrawUsage)
  const indices = []
  for (let i = 0; i < capacity - 1; i++) {
    for (const offset of [0, 1, 3, 4]) {
      const a = i * 6 + offset
      indices.push(a, a + 1, a + 6, a + 1, a + 7, a + 6)
    }
  }
  geometry.setIndex(indices)
  geometry.setAttribute('position', positions)
  geometry.setAttribute('color', colors)
  const material = new MeshBasicMaterial({
    vertexColors: true, side: DoubleSide, transparent: true, depthWrite: false, forceSinglePass: true,
  })
  const mesh = new Mesh(geometry, material)
  mesh.name = 'Foam trail'
  mesh.frustumCulled = false
  mesh.visible = false

  function update(p: Pose, t: number, height: number) {
    const boat = p.mode !== 'surf'
    const latest = history[head]
    if (samples && (t < latest.t || Math.hypot(latest.x - p.x, latest.z - p.z) > 6)) samples = 0
    if (!samples || t - sampled >= interval) {
      sampled = t
      head = (head + 1) % capacity
      samples = Math.min(capacity, samples + 1)
    }
    const tip = history[head]
    const offset = (boat ? 1.1 : 0.42) * (p.speed < 0 ? -1 : 1)
    tip.dx = Math.cos(p.yaw)
    tip.dz = -Math.sin(p.yaw)
    tip.x = p.x + offset * tip.dz
    tip.z = p.z - offset * tip.dx
    tip.t = t
    tip.power = height > 0.12 ? 0 : Math.min(1, Math.max(0, Math.abs(p.speed) - 0.6) / (boat ? 12 : 7))

    mesh.rotation.y = -p.yaw
    let active = false
    for (let i = 0; i < samples; i++) {
      const s = history[(head - i + capacity) % capacity]
      const age = (t - s.t) / lifetime
      if (age > 1) {
        samples = i
        break
      }
      const spread = (boat ? 0.46 : 0.16) + age * s.power * (boat ? 3.6 : 1.9)
      const alpha = s.power * (1 - age) ** 2 * (0.54 + 0.09 * Math.sin(25 * s.t))
      active ||= alpha > 0.01
      for (let j = 0; j < 6; j++) {
        const center = j % 3 === 1
        const width = (j % 3 - 1) * (0.22 + age * 0.68)
        const lateral = (j < 3 ? -1 : 1) * (spread + width)
        const x = s.x + s.dx * lateral
        const z = s.z + s.dz * lateral
        const wave = swell(x, z, t)
        const y = wave + Math.min(0, wave * 2.8 - 0.25)
        const k = 6 * i + j
        positions.setXYZ(k, x - p.x, y - p.y, z - p.z)
        colors.setXYZW(k, 0.82, 1, 0.97, center ? alpha : 0)
      }
    }
    mesh.visible = active && samples > 1
    if (!mesh.visible) return
    geometry.setDrawRange(0, (samples - 1) * 24)
    positions.needsUpdate = colors.needsUpdate = true
  }

  function clear() {
    mesh.visible = false
    samples = 0
  }

  function dispose() {
    mesh.removeFromParent()
    geometry.dispose()
    material.dispose()
  }
  return { mesh, update, clear, dispose }
}
