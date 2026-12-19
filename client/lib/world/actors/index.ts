import { Group, MathUtils } from 'three'
import type { Pose, Profile } from '../types'
import { avatar } from './avatar'
import { shadow } from './model'
import { Motion } from './motion'
import { vehicle } from './vehicles'
import { createWake } from './wake'
import { createCompanion } from '../companion'
import { atSea } from '../geography'
import { regionalHeight } from '../region'
import { rampHeight, swell } from '../stunts'

export { photoToProfile } from './helper'

const mounts = {
  walk: [0.62, 0.45, 0.8],
  car: [1.557, 2.971, 0.56],
  boat: [1.286, 2.531, 0.35],
  skate: [0.533, 0.788, 0.82],
  glide: [2.46, 1.42, 1.15],
  plane: [3.16, 2.93, 1.15],
  helicopter: [2.43, 2.87, 1.25],
  surf: [0.67, 1.53, 0.1],
} as const

function enclosed(mode: Pose['mode']) {
  return mode === 'plane' || mode === 'helicopter'
}

export function createActor(initial: Profile, occupied = true) {
  const root = new Group()
  const companion = createCompanion(root, initial.companion)
  const contact = shadow()
  const motion = new Motion()
  let profile = initial
  let person = occupied ? avatar(profile) : undefined
  let mode: Pose['mode'] = 'walk'
  let carColor: string | undefined
  let ride: ReturnType<typeof vehicle> | undefined
  let wake: ReturnType<typeof createWake> | undefined
  let turn = 0
  let lastYaw: number | undefined
  let firstPerson = false
  if (person) root.add(person.mesh)
  root.add(contact)

  function setMode(next: Pose['mode']) {
    ride?.dispose()
    wake?.dispose()
    wake = next === 'surf' || next === 'boat' ? createWake() : undefined
    if (wake) root.add(wake.mesh)
    mode = next
    turn = 0
    lastYaw = undefined
    if (person) person.mesh.visible = !firstPerson && !enclosed(mode)
    const view = firstPerson && enclosed(mode) ? 'cockpit' : mode
    const paint = view === 'car' && carColor ? carColor : profile.color
    ride = view === 'walk' ? undefined : vehicle(view, paint)
    if (ride) root.add(ride.mesh)
  }

  function setProfile(next: Profile) {
    companion.set(next.companion)
    if (profile.color === next.color && profile.hair === next.hair && profile.skin === next.skin &&
      profile.style === next.style && profile.photo === next.photo) return
    const repaint = profile.color !== next.color && mode !== 'walk' && !carColor
    profile = next
    if (person) {
      person.dispose()
      person = avatar(profile)
      root.add(person.mesh)
      person.mesh.visible = !firstPerson && !enclosed(mode)
    }
    if (repaint) setMode(mode)
  }

  function update(pose: Pose, elapsed: number, dt: number) {
    const paint = pose.mode === 'car' ? pose.carColor : undefined
    if (pose.mode !== mode || paint !== carColor) {
      carColor = paint
      setMode(pose.mode)
    }
    root.position.set(pose.x, pose.y, pose.z)
    root.rotation.y = pose.yaw

    const delta = pose.yaw - (lastYaw ?? pose.yaw)
    const rate = Math.atan2(Math.sin(delta), Math.cos(delta)) / Math.max(dt, 0.001)
    lastYaw = pose.yaw
    turn = MathUtils.damp(turn, MathUtils.clamp(rate / 1.7, -1, 1), 9, dt)
    companion.update(pose, elapsed, turn, firstPerson)
    const [width, length, pivot] = mounts[mode]
    const cockpit = firstPerson && enclosed(mode)
    const bank = mode === 'surf' ? 0.18 : enclosed(mode) ? Math.min(1, pose.y) * 0.37 : 0
    const pitch = cockpit ? 0 : pose.pitch ?? 0
    const roll = cockpit ? 0 : pose.roll ?? -turn * bank
    const mount = ride?.mesh ?? person?.mesh
    if (!mount) return
    mount.rotation.set(pitch, 0, roll)
    mount.position.set(0, -pivot, 0).applyQuaternion(mount.quaternion)
    mount.position.y += pivot
    ride?.animate(elapsed, dt, pose.speed, turn, pose)
    const { x, y, z } = pose
    const afloat = mode === 'car' && atSea(pose)
    if (afloat && !wake) {
      wake = createWake()
      root.add(wake.mesh)
    }
    const water = afloat || mode === 'surf' || mode === 'boat'
    const floor = water ? swell(x, z, elapsed) - (afloat ? 0.46 : 0) : y > 0 ? rampHeight(x, z) + regionalHeight(x, z) : 0
    const jump = Math.max(0, y - floor)
    if (person?.mesh.visible) {
      motion.animate(person, pose, elapsed, dt, turn, jump)
      if (ride) {
        person.mesh.quaternion.copy(mount.quaternion)
        person.mesh.position.copy(mount.position)
        if (mode === 'car' || mode === 'boat') {
          person.hips.position.applyQuaternion(ride.body.quaternion).add(ride.body.position)
          person.hips.quaternion.copy(ride.body.quaternion)
        }
      }
    }
    if (water) wake?.update(pose, elapsed, jump)
    else if (wake) wake.clear()
    contact.visible = !afloat
    contact.scale.set(width, 1, length)
    contact.position.y = 0.027 - jump
    contact.material.opacity = 1 / (1 + jump)
  }

  function setFirstPerson(enabled: boolean) {
    if (firstPerson === enabled) return
    firstPerson = enabled
    if (enclosed(mode)) setMode(mode)
    else if (person) person.mesh.visible = !enabled
  }

  function dispose() {
    companion.dispose()
    root.removeFromParent()
    person?.dispose()
    ride?.dispose()
    wake?.dispose()
    contact.geometry.dispose()
    contact.material.dispose()
    root.clear()
  }

  return { root, update, setProfile, setFirstPerson, dispose }
}
