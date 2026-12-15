import assert from 'node:assert/strict'
import test from 'node:test'
import { Raycaster, Scene, SkinnedMesh, Vector3 } from 'three'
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
  const modes: Pose['mode'][] = ['walk', 'car', 'boat', 'skate', 'walk']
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
    assert.equal(parts.filter(part => part.visible).length, parts.length - 1)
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
