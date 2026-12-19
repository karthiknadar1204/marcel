import assert from 'node:assert/strict'
import test from 'node:test'
import { Euler, Mesh, Quaternion, Raycaster, Scene, SkinnedMesh, Vector3 } from 'three'
import { spawn } from '../layout'
import type { Pose, Profile } from '../types'
import { createActor, photoToProfile } from './index'

const profile: Profile = {
  name: 'Lux', color: '#ff623c', skin: '#d9956e', hair: '#36232b', style: 'cap', photo: '',
}

test('the complete animated body stays in one draw and follows the player across ride changes', () => {
  const actor = createActor(profile)
  const scene = new Scene()
  scene.add(actor.root)
  const modes: Pose['mode'][] = ['walk', 'car', 'boat', 'skate', 'surf', 'plane', 'helicopter', 'walk']
  for (const mode of modes) {
    const pose = { ...spawn, x: -3, yaw: Math.PI / 3, speed: 6, mode, y: mode === 'boat' ? -0.18 : 0 }
    for (let i = 0; i < 60; i++) {
      actor.update(pose, i / 60, 1 / 60)
      scene.updateMatrixWorld()
    }
    assert.deepEqual(actor.root.position.toArray(), [pose.x, pose.y, pose.z])
    assert.equal(actor.root.rotation.y, pose.yaw)
    const parts = actor.root.children.filter(part => part instanceof SkinnedMesh)
    assert.equal(parts.length, mode === 'walk' ? 1 : 2)
    for (const mesh of parts) {
      mesh.computeBoundingBox()
      assert.ok(mesh.boundingBox)
      assert.ok(mesh.boundingBox.min.toArray().every(Number.isFinite))
      assert.ok(mesh.boundingBox.max.toArray().every(Number.isFinite))
    }
    actor.setFirstPerson(true)
    const visible = actor.root.children.filter(part => part instanceof SkinnedMesh && part.visible)
    assert.equal(visible.length, parts.length - 1)
    actor.setFirstPerson(false)
  }
  actor.dispose()
  assert.equal(scene.children.length, 0)
})

test('the glider banks into turns and keeps first-person flight unobstructed after outfit changes', () => {
  const actor = createActor(profile)
  const pose: Pose = { ...spawn, y: 42, mode: 'glide', speed: 18, yaw: 0 }
  actor.setFirstPerson(true)
  actor.update(pose, 0, 1 / 60)
  const visible = () => actor.root.children.filter(part => part instanceof SkinnedMesh && part.visible)
  assert.equal(visible().length, 1)
  actor.setProfile({ ...profile, color: '#2579bd' })
  assert.equal(visible().length, 1)
  actor.setFirstPerson(false)

  const [pilot, wing] = visible()
  assert.ok(pilot instanceof SkinnedMesh && wing instanceof SkinnedMesh)
  let time = 0
  for (const direction of [-1, 1]) {
    for (let i = 0; i < 60; i++) {
      pose.yaw += direction * 0.03
      time += 1 / 60
      actor.update(pose, time, 1 / 60)
    }
    actor.root.updateMatrixWorld()
    pilot.computeBoundingBox()
    wing.computeBoundingBox()
    assert.ok(pilot.boundingBox && wing.boundingBox)
    assert.ok(pilot.boundingBox.min.y < 0.2)
    assert.ok(pilot.boundingBox.max.y > 1.65)
    assert.ok(wing.boundingBox.max.x - wing.boundingBox.min.x > 4.8)
    const tip = new Vector3()
    const heights = [0, 0]
    for (let vertex = 0; vertex < wing.geometry.getAttribute('position').count; vertex++) {
      wing.getVertexPosition(vertex, tip)
      if (Math.abs(tip.x) < 2) continue
      const side = tip.x < 0 ? 0 : 1
      heights[side] = Math.max(heights[side], tip.y)
    }
    assert.ok(direction * (heights[0] - heights[1]) > 0.6)

    actor.setFirstPerson(true)
    assert.deepEqual(visible(), [wing])
    const eye = actor.root.localToWorld(new Vector3(0, 1.62, 0))
    for (const pitch of [0, 0.28, 0.48]) {
      const forward = new Vector3(0, -Math.sin(pitch), Math.cos(pitch)).applyQuaternion(actor.root.quaternion)
      const ray = new Raycaster(eye, forward)
      assert.equal(ray.intersectObject(wing).length, 0)
    }
    actor.setFirstPerson(false)
  }
  actor.dispose()
})

test('avatar changes release replaced meshes and every emote produces a finite skinned pose', () => {
  const actor = createActor(profile)
  const actions: Pose['emote'][] = ['wave', 'cheer', 'sit', 'dance', '']
  let disposed = 0
  for (const style of ['curls', 'bun', 'bob', 'short', 'beanie', 'cap']) {
    const previous = actor.root.children.find(part => part instanceof SkinnedMesh)
    assert.ok(previous)
    previous.geometry.addEventListener('dispose', () => { disposed++ })
    actor.setProfile({ ...profile, style })
    const mesh = actor.root.children.find(part => part instanceof SkinnedMesh)
    assert.ok(mesh)
    for (const emote of actions) {
      for (let i = 0; i < 60; i++) actor.update({ ...spawn, emote }, i / 60, 1 / 60)
      actor.root.updateMatrixWorld()
      mesh.computeBoundingBox()
      assert.ok(mesh.boundingBox)
      assert.ok(mesh.boundingBox.min.y > -0.12)
      assert.ok(mesh.boundingBox.max.y > 1)
      if (emote === 'sit') assert.ok(mesh.boundingBox.max.y < 1.39)
    }
  }
  actor.dispose()
  assert.equal(disposed, 6)
})

test('portrait conversion rejects oversized or unsupported uploads before decoding', async () => {
  await assert.rejects(photoToProfile(new File(['<svg/>'], 'bad.svg', { type: 'image/svg+xml' })), /JPEG/)
  const large = new File([new Uint8Array(8 * 1024 * 1024 + 1)], 'large.jpg', { type: 'image/jpeg' })
  await assert.rejects(photoToProfile(large), /8 MB/)
})

test('the rider and ride rotate around a common pivot while the contact shadow remains on the ground', () => {
  const actor = createActor(profile)
  for (const mode of ['car', 'skate', 'surf'] as const) {
    for (const angle of [Math.PI / 2, Math.PI, Math.PI * 1.5, Math.PI * 2]) {
      const pose = { ...spawn, mode, speed: 14, y: 6, yaw: 0.86, pitch: -angle, roll: angle }
      actor.update(pose, angle, 1 / 60)
      actor.root.updateMatrixWorld()
      const parts = actor.root.children.filter(part => part instanceof SkinnedMesh)
      const [rider, ride] = parts
      assert.ok(rider.visible && ride.visible)
      assert.equal(rider.position.distanceTo(ride.position), 0)
      const tilt = new Quaternion().setFromEuler(new Euler(-angle, 0, angle))
      assert.ok(tilt.angleTo(rider.quaternion) < 0.00001)
      assert.ok(tilt.angleTo(ride.quaternion) < 0.00001)
      const shadow = actor.root.children.find(child => child instanceof Mesh && !(child instanceof SkinnedMesh))
      assert.ok(shadow)
      const center = shadow.getWorldPosition(new Vector3())
      assert.ok(Math.abs(center.y - 0.027) < 1e-6)
      assert.equal(shadow.rotation.x, 0)
      assert.equal(shadow.rotation.z, 0)
    }
  }
  actor.update(spawn, 7, 1 / 60)
  const rider = actor.root.children.find(part => part instanceof SkinnedMesh)
  assert.ok(rider && rider.quaternion.angleTo(new Quaternion()) < 1e-6)
  actor.dispose()
})

test('aircraft rest on their gear, animate in flight and maintain a level open-view cockpit', () => {
  const actor = createActor(profile)
  function active() {
    const models = actor.root.children.filter(part => part instanceof SkinnedMesh && part.visible)
    assert.equal(models.length, 1)
    assert.ok(models[0] instanceof SkinnedMesh)
    return models[0]
  }
  for (const mode of ['plane', 'helicopter'] as const) {
    actor.update({ ...spawn, mode }, 0, 1 / 60)
    actor.root.updateMatrixWorld()
    const outside = active()
    outside.computeBoundingBox()
    assert.ok(outside.boundingBox)
    assert.ok(Math.abs(outside.boundingBox.min.y) < 0.01)
    const vertices = outside.geometry.getAttribute('position').count
    const before = Array.from({ length: vertices }, (_, i) => outside.getVertexPosition(i, new Vector3()))
    const pose = { ...spawn, mode, speed: 23, y: 34, yaw: 0.91, pitch: -0.32, roll: 0.67 }
    actor.update(pose, 0.05, 0.05)
    actor.root.updateMatrixWorld()
    const displaced = before.filter((v, i) => v.distanceTo(outside.getVertexPosition(i, new Vector3())) > 0.37)
    assert.ok(displaced.length > 30)
    const tilt = new Quaternion().setFromEuler(new Euler(pose.pitch, 0, pose.roll))
    assert.ok(tilt.angleTo(outside.quaternion) < 1e-6)
    if (mode === 'helicopter') {
      const tips = before.filter(v => v.y > 2.4 && Math.hypot(v.x, v.z) > 2.75)
      assert.ok(tips.length > 0)
      const sum = tips.reduce((total, tip) => total.add(tip), new Vector3())
      assert.ok(Math.hypot(sum.x, sum.z) / tips.length < 0.01)
    }
    actor.setFirstPerson(true)
    actor.update(pose, 0.1, 0.05)
    actor.root.updateMatrixWorld()
    const inside = active()
    assert.equal(outside.parent, null)
    assert.ok(inside.quaternion.angleTo(new Quaternion()) < 1e-6)
    const eye = actor.root.localToWorld(new Vector3(0, 1.62, 0))
    for (const pitch of [0, 0.28, 0.48, 0.69]) {
      const forward = new Vector3(0, -Math.sin(pitch), Math.cos(pitch)).applyQuaternion(actor.root.quaternion)
      const hits = new Raycaster(eye, forward).intersectObject(inside)
      assert.equal(hits.length > 0, pitch === 0.69)
    }
    actor.setFirstPerson(false)
    assert.equal(inside.parent, null)
  }
  actor.dispose()
})

test('the surf wake responds to speed and disappears when jumping or rolling', () => {
  const actor = createActor(profile)
  actor.setFirstPerson(true)
  function wakeLength(speed: number, y: number, roll: number) {
    actor.update({ ...spawn, mode: 'surf', y, speed, roll }, 1.75, 1 / 60)
    actor.root.updateMatrixWorld()
    const board = actor.root.children.find(part => part instanceof SkinnedMesh && part.visible)
    assert.ok(board instanceof SkinnedMesh)
    board.computeBoundingBox()
    assert.ok(board.boundingBox)
    return -board.boundingBox.min.z
  }
  assert.ok(wakeLength(0, 0, 0) < 1.1)
  assert.ok(wakeLength(13, 1.2, 0.17) > 2.7)
  assert.ok(wakeLength(13, 2.4, 0) < 1.1)
  assert.ok(wakeLength(13, 0.4, 0.85) < 1.1)
  assert.ok(wakeLength(13, 0.5, 0) > 2.7)
  actor.dispose()
})

test('foot contact follows the ramp surface and the rider bends on landing', () => {
  const actor = createActor(profile)
  const pose = { ...spawn, x: 138, z: 64, y: 3.25 }
  actor.update(pose, 0, 1 / 60)
  const rider = actor.root.children.find(part => part instanceof SkinnedMesh)
  const shadow = actor.root.children.find(child => child instanceof Mesh && !(child instanceof SkinnedMesh))
  assert.ok(rider instanceof SkinnedMesh && shadow)
  const center = shadow.getWorldPosition(new Vector3())
  assert.ok(Math.abs(center.y - pose.y - 0.027) < 1e-6)
  const headHeight = () => {
    actor.root.updateMatrixWorld()
    rider.computeBoundingBox()
    assert.ok(rider.boundingBox)
    return rider.boundingBox.max.y
  }
  const standing = headHeight()
  for (let i = 1; i <= 30; i++) actor.update({ ...pose, y: 4.3 }, i / 60, 1 / 60)
  actor.update(pose, 31 / 60, 1 / 60)
  assert.ok(headHeight() < standing - 0.06)
  for (let i = 32; i <= 90; i++) actor.update(pose, i / 60, 1 / 60)
  assert.ok(Math.abs(headHeight() - standing) < 0.04)
  actor.dispose()
})

test('foam follows the boat and surfer through turns, fades at rest and clears on travel', () => {
  const actor = createActor(profile)
  for (const mode of ['boat', 'surf'] as const) {
    const pose = { ...spawn, mode, x: 50, z: 120, speed: 12 }
    for (let frame = 0; frame < 60; frame++) {
      pose.yaw = frame * Math.PI / 120
      pose.x += Math.sin(pose.yaw) * 0.2
      pose.z += Math.cos(pose.yaw) * 0.2
      actor.update(pose, frame / 60, 1 / 60)
    }
    actor.root.updateMatrixWorld()
    const trail = actor.root.getObjectByName('Foam trail')
    assert.ok(trail instanceof Mesh && trail.visible)
    const position = trail.geometry.getAttribute('position')
    const aft = new Vector3().fromBufferAttribute(position, 17 * 6 + 1)
    const old = trail.localToWorld(aft)
    assert.ok(old.x < pose.x - 3 && old.z < pose.z - 1)
    for (let frame = 60; frame < 125; frame++) actor.update({ ...pose, speed: 0 }, frame / 60, 1 / 60)
    assert.ok(!trail.visible)
    actor.update({ ...pose, x: -305 }, 2.1, 1 / 60)
    assert.ok(!trail.visible)
    const disposed = new Set<string>()
    trail.geometry.addEventListener('dispose', () => disposed.add('geometry'))
    trail.material.addEventListener('dispose', () => disposed.add('material'))
    actor.update(spawn, 2.2, 1 / 60)
    assert.equal(trail.parent, null)
    assert.equal(disposed.size, 2)
  }
  actor.dispose()
})

test('the surfer kicks up a short splash on landing even when speed is zero', () => {
  const actor = createActor(profile)
  actor.setFirstPerson(true)
  function extent(time: number, y: number) {
    actor.update({ ...spawn, mode: 'surf', y }, time, 1 / 60)
    actor.root.updateMatrixWorld()
    const mesh = actor.root.children.find(part => part instanceof SkinnedMesh && part.visible)
    assert.ok(mesh instanceof SkinnedMesh)
    mesh.computeBoundingBox()
    assert.ok(mesh.boundingBox)
    return mesh.boundingBox.max.y
  }
  const height = extent(0, 0)
  extent(0.3, 2)
  assert.ok(extent(0.65, 0) > height + 0.25)
  assert.equal(extent(1.3, 0), height)
  actor.dispose()
})

test('the same two hands stay on the steering wheel through left and right turns on road and water', () => {
  const actor = createActor(profile)
  const palm = new Vector3()
  const rim = new Vector3()
  for (const mode of ['car', 'boat'] as const) {
    const pose: Pose = { ...spawn, mode, x: 55, z: mode === 'car' ? 0 : 100, speed: 9 }
    actor.update(pose, 0, 1 / 60)
    const driver = actor.root.children.find(part => part instanceof SkinnedMesh)
    const wheel = actor.root.getObjectByName('Steering wheel')
    assert.ok(driver instanceof SkinnedMesh && wheel)
    for (const direction of [-1, 1]) {
      for (let frame = 1; frame <= 60; frame++) {
        pose.yaw += direction * 0.03
        pose.speed += direction * 0.12
        actor.update(pose, frame / 60, 1 / 60)
        actor.root.updateMatrixWorld()
        const elbows = driver.skeleton.bones.filter(bone => bone.name === 'Elbow')
        assert.equal(elbows.length, 2)
        for (const joint of elbows) {
          assert.ok(joint.parent)
          const side = Math.sign(joint.parent.position.x)
          joint.localToWorld(palm.set(0, -0.28, 0))
          wheel.localToWorld(rim.set(0.157 * side, 0, 0))
          assert.ok(palm.distanceTo(rim) < 0.005)
        }
      }
      assert.ok(wheel.rotation.z * direction > 0.62)
    }
  }
  actor.dispose()
})

test('parked vehicles use only a vehicle skeleton', () => {
  const actor = createActor(profile, false)
  const car: Pose = { ...spawn, mode: 'car' }
  actor.update(car, 0, 1 / 60)
  actor.setProfile({ ...profile, style: 'bob', color: '#007369' })
  actor.update(car, 1, 1 / 60)
  const meshes = actor.root.children.filter(part => part instanceof SkinnedMesh)
  assert.equal(meshes.length, 1)
  assert.ok(meshes[0].visible && meshes[0].getObjectByName('Steering wheel'))
  actor.dispose()
})
