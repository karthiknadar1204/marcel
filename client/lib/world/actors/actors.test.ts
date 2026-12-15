import assert from 'node:assert/strict'
import test from 'node:test'
import { Scene, SkinnedMesh } from 'three'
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
