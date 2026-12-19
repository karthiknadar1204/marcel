import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import { spawn } from '../layout'
import type { Profile } from '../types'
import { avatar } from './avatar'
import { Motion } from './motion'

const profile: Profile = {
  name: 'Flo', color: '#ffc33b', skin: '#f2b98a', hair: '#36232b', style: 'beanie', photo: '',
}

test('steps keep a planted foot stationary across walking, jogging and sprinting at 30–120 Hz', () => {
  const actor = avatar(profile)
  const point = new Vector3()
  for (const fps of [30, 60, 120]) {
    const motion = new Motion()
    const dt = 1 / fps
    for (const speed of [1.8, 3.1, 4.3, 8]) {
      const feet = [new Vector3(), new Vector3()]
      const contacts = [0, 0]
      let previousHead = 0
      for (let i = 0; i < fps * 2; i++) {
        motion.animate(actor, { ...spawn, speed }, i * dt, dt, 0, 0)
        actor.mesh.updateMatrixWorld()
        actor.head.getWorldPosition(point)
        if (i > fps) assert.ok(Math.abs(point.y - previousHead) < 5 / fps)
        previousHead = point.y
        for (const [side, { ankle }] of actor.legs.entries()) {
          ankle.getWorldPosition(point)
          assert.ok(point.y >= 0.111)
          const previous = feet[side]
          if (i > fps && point.y < 0.113 && previous.y < 0.113) {
            contacts[side]++
            assert.ok(Math.abs(point.z - previous.z + speed * dt) < 0.3 / fps)
          }
          previous.copy(point)
        }
      }
      assert.ok(contacts.every(count => count >= fps * 0.1))
    }
  }
  actor.dispose()
})

test('gestures lift brows and widen the smile while a turn banks the chest and leads with the head', () => {
  const actor = avatar(profile)
  const motion = new Motion()
  const dt = 1 / 60
  motion.animate(actor, spawn, 0, dt, 0, 0)
  const neutral = actor.brows.position.y
  assert.ok(actor.eyes.scale.y > 0.99)
  for (let i = 1; i < 60; i++) motion.animate(actor, { ...spawn, emote: 'wave' }, i * dt, dt, 0, 0)
  assert.ok(actor.brows.position.y > neutral + 0.015 && actor.smile.scale.y > 2)
  for (const turn of [-1, 1]) {
    for (let i = 0; i < 60; i++) motion.animate(actor, { ...spawn, speed: 8 }, i * dt, dt, turn, 0)
    assert.ok(actor.chest.rotation.z * turn < -0.12)
    assert.ok(actor.head.rotation.y * turn > 0.12)
    assert.ok(actor.smile.scale.y < 1.001)
  }
  for (let i = 0; i < 60; i++) motion.animate(actor, spawn, i * dt, dt, 0, 0)
  assert.ok(Math.abs(actor.chest.rotation.z) < 0.001)
  assert.ok(Math.abs(actor.hips.position.y - 0.767) < 0.001)
  actor.dispose()
})
