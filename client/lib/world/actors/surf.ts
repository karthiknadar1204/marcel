import { MathUtils } from 'three'
import type { Pose } from '../types'
import type { Model, Part } from './model'

const cyan = '#9dedf9'
const foam = '#e2fff9'
const gold = '#ffbf39'
const navy = '#1b3446'

function board(body: Part, color: string) {
  body.loft(color, [
    [-1.07, 0.296, 0.05, 0.056], [-0.831, 0.486, 0.086, 0.022],
    [-0.317, 0.652, 0.098, 0.003], [0.143, 0.689, 0.108, 0.003],
    [0.744, 0.519, 0.092, 0.031], [1.148, 0.201, 0.068, 0.117], [1.291, 0.03, 0.023, 0.169],
  ])
  body.loft('#fff3ce', [
    [-1.026, 0.194, 0.039, 0.069], [-0.742, 0.43, 0.057, 0.052],
    [-0.235, 0.548, 0.066, 0.039], [0.218, 0.558, 0.065, 0.041],
    [0.707, 0.434, 0.062, 0.063], [1.11, 0.135, 0.037, 0.134], [1.182, 0.04, 0.027, 0.151],
  ])
  body.box(gold, [0, 0.077, -0.018], [0.03, 0.014, 1.298])
  body.tube(navy, [0, 0.109, 0.786], [0.183, 0.016, 0.183], [-0.141, 0, 0])
  body.tube(gold, [0, 0.119, 0.785], [0.119, 0.011, 0.119], [-0.141, 0, 0])
  for (const side of [-1, 1]) {
    body.rounded(navy, [side * 0.077, 0.091, -0.773], [0.131, 0.029, 0.371], [0.039, side * 0.067, 0])
    body.hull(gold, [[-0.173, 0.022, 0.068, -0.86], [0.006, 0.03, 0.234, -0.788]], [side * 0.149, 0, 0])
  }
  body.hull(navy, [[-0.201, 0.023, 0.064, -1.032], [0.024, 0.039, 0.248, -0.899]])
}

function spray(water: Part, side: number) {
  const spray = water.joint(0, 0, 0)
  for (let i = 0; i < 7; i++) {
    spray.oval(i % 2 ? cyan : foam, [side * (0.289 + 0.096 * i), 0.008, -0.117 - i * 0.257],
      [0.097 + 0.018 * i, 0.074, 0.39], [0.015, -side * 0.359, 0])
    spray.oval(i % 3 ? foam : cyan, [side * (0.308 + 0.048 * i), 0.011, -0.726 - i * 0.34],
      [0.081 + 0.009 * i, 0.047, 0.475], [0, -side * 0.148, 0])
  }
  const drops = Array.from({ length: 4 }, (_, i) => {
    const burst = spray.joint(0, 0, 0)
    burst.oval(foam, [0, 0, 0], [0.061, 0.064, 0.109])
    burst.oval(cyan, [0.059 * side, 0.043, -0.055], [0.039, 0.043, 0.055])
    return { burst, offset: i / 4 + side * 0.073 }
  })

  return (time: number, power: number, turn: number, impact: number) => {
    const lift = 0.248 + 0.169 * turn * side + impact * 0.53
    spray.scale.set(0.88 + 0.19 * power + impact * 0.48, power, 0.35 + 0.65 * power)
    spray.rotation.y = -turn * 0.32
    for (const { burst, offset } of drops) {
      const t = (time * 2.64 + 1 + offset) % 1
      burst.position.set(side * (0.217 + t * 0.62), 4 * t * (1 - t) * lift, -0.25 - 1.21 * t)
      burst.scale.setScalar(1.21 - t * 0.94)
    }
  }
}

export function surf(model: Model, color: string) {
  const { body } = model
  board(body, color)
  const water = body.joint(0, 0, 0)
  const wakes = [-1, 1].map(side => spray(water, side))
  let wasAirborne = false
  let landed = -Infinity
  return (time: number, _dt: number, speed: number, turn: number, pose: Pose) => {
    const airborne = pose.y > 1.45 || Math.abs(pose.pitch ?? 0) > 0.5 || Math.abs(pose.roll ?? 0) > 0.5
    if (wasAirborne && !airborne) landed = time
    wasAirborne = airborne
    const impact = MathUtils.clamp(1 - (time - landed) / 0.39, 0, 1)
    const power = MathUtils.clamp(Math.abs(speed) / 9, impact, 1)
    if (airborne || power < 0.04) {
      water.scale.setScalar(0)
      return
    }
    water.scale.setScalar(Math.min(1, 4 * power))
    if (body.parent) water.quaternion.copy(body.parent.quaternion).invert()
    for (const wake of wakes) wake(time, power, turn, impact)
  }
}
