import { Group, MathUtils } from 'three'
import type { Pose, Profile } from '../types'
import { avatar } from './avatar'
import { shadow } from './model'
import { Motion } from './motion'
import { vehicle } from './vehicles'

export { photoToProfile } from './helper'

const shadowRadius = {
  walk: [0.62, 0.45],
  car: [1.557, 2.971],
  boat: [1.286, 2.531],
  skate: [0.533, 0.788],
  glide: [2.46, 1.42],
}

export function createActor(initial: Profile) {
  const root = new Group()
  const contact = shadow()
  const motion = new Motion()
  let profile = initial
  let person = avatar(profile)
  let mode: Pose['mode'] = 'walk'
  let ride: ReturnType<typeof vehicle> | undefined
  let turn = 0
  let lastYaw: number | undefined
  let firstPerson = false
  root.add(person.mesh, contact)

  function setMode(next: Pose['mode']) {
    ride?.dispose()
    mode = next
    ride = mode === 'walk' ? undefined : vehicle(mode, profile.color)
    if (ride) root.add(ride.mesh)
  }

  function setProfile(next: Profile) {
    if (profile.color === next.color && profile.hair === next.hair && profile.skin === next.skin &&
      profile.style === next.style && profile.photo === next.photo) return
    const repaint = profile.color !== next.color && mode !== 'walk'
    profile = next
    person.dispose()
    person = avatar(profile)
    root.add(person.mesh)
    person.mesh.visible = !firstPerson
    if (repaint) setMode(mode)
  }

  function update(pose: Pose, elapsed: number, dt: number) {
    if (pose.mode !== mode) setMode(pose.mode)
    root.position.set(pose.x, pose.y, pose.z)
    root.rotation.y = pose.yaw

    const delta = pose.yaw - (lastYaw ?? pose.yaw)
    const rate = Math.atan2(Math.sin(delta), Math.cos(delta)) / Math.max(dt, 0.001)
    lastYaw = pose.yaw
    turn = MathUtils.damp(turn, MathUtils.clamp(rate / 1.7, -1, 1), 9, dt)
    ride?.animate(elapsed, dt, pose.speed, turn)
    if (!firstPerson) motion.animate(person, pose, elapsed, dt, turn)

    const jump = Math.max(0, pose.y)
    const [width, length] = shadowRadius[mode]
    contact.scale.set(width, 1, length)
    contact.position.y = 0.027 - jump
    contact.material.opacity = 1 / (1 + jump)
  }

  function setFirstPerson(enabled: boolean) {
    firstPerson = enabled
    person.mesh.visible = !enabled
  }

  function dispose() {
    root.removeFromParent()
    person.dispose()
    ride?.dispose()
    contact.geometry.dispose()
    contact.material.dispose()
    root.clear()
  }

  return { root, update, setProfile, setFirstPerson, dispose }
}

