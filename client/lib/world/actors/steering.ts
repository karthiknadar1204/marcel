import { MathUtils, Quaternion, Vector3 } from 'three'
import type { Avatar } from './avatar'
import type { Part } from './model'

const center = new Vector3(0, 0.903, 0.161)
const tilt = Math.PI / 2 - 1.18
const radius = 0.157
const lock = 0.67
const grip = new Vector3()
const inverse = new Quaternion()

export function steeringWheel(body: Part) {
  body.tube('#1d2232', [0, 0.833, 0.327], [0.071, 0.324, 0.071], [-1.18, 0, 0])
  const wheel = body.joint(center.x, center.y, center.z)
  wheel.name = 'Steering wheel'
  wheel.rim('#302735', radius)
  wheel.box('#bcccd2', [0, 0, 0], [0.309, 0.03, 0.028])
  wheel.box('#bcccd2', [0, -0.073, 0], [0.031, 0.153, 0.028])
  wheel.tube('#302735', [0, 0, 0], [0.109, 0.046, 0.109], [Math.PI / 2, 0, 0])
  wheel.box('#ffcd60', [0, radius, 0], [0.032, 0.04, 0.04])
  return (turn: number) => wheel.rotation.set(tilt, 0, lock * turn)
}

export function drive(actor: Avatar, t: number, turn: number, acceleration: number, landing: number) {
  const { hips, head, chest, legs } = actor
  hips.position.set(0, 0.601 - landing * 0.041, -0.25)
  hips.rotation.set(0, 0, 0)
  chest.rotation.set(0.052 - 0.085 * acceleration + 0.103 * landing, turn * 0.04, -turn * 0.08)
  head.rotation.set(-chest.rotation.x * 0.81 + Math.sin(t * 1.76) * 0.019, turn * 0.294, turn * 0.044)
  inverse.copy(chest.quaternion).invert()

  const rotation = turn * lock
  const vertical = Math.sin(rotation) * radius
  const horizontal = Math.cos(rotation) * radius
  for (const { side, shoulder, elbow, thigh, knee, ankle } of legs) {
    grip.set(side * horizontal, side * vertical * Math.cos(tilt), side * vertical * Math.sin(tilt))
    grip.add(center).sub(hips.position).applyQuaternion(inverse).sub(shoulder.position)
    const arm = -elbow.position.y
    const forearm = 0.28
    const reach = MathUtils.clamp(grip.length(), forearm - arm, forearm + arm)
    const along = (arm ** 2 + reach ** 2 - forearm ** 2) / (2 * reach)
    const shoulderAngle = Math.acos(MathUtils.clamp(along / arm, -1, 1))
    const elbowAngle = Math.acos(MathUtils.clamp((reach - along) / forearm, -1, 1))
    shoulder.rotation.set(
      shoulderAngle - Math.atan2(Math.hypot(grip.x, grip.z), -grip.y),
      Math.atan2(grip.x, grip.z), 0, 'YXZ',
    )
    elbow.rotation.set(-shoulderAngle - elbowAngle, 0, 0)
    const pedal = side * acceleration * 0.068
    thigh.rotation.set(-1.602 + pedal, 0, side * 0.177)
    knee.rotation.set(0.812 - pedal * 1.5, 0, 0)
    ankle.rotation.set(0.56 + pedal, 0, -thigh.rotation.z)
  }
}
