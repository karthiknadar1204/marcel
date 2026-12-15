import type { Pose } from '../types'
import type { Model, Part, Triple } from './model'

const navy = '#203247'
const black = '#152333'
const white = '#fcf5d9'
const yellow = '#ffca45'
const axis: Triple = [Math.PI / 2, 0, 0]

function gauge(panel: Part, x: number) {
  const dial = panel.joint(x, 0, 0)
  dial.tube('#98afba', [0, 0, -0.032], [0.185, 0.024, 0.185], axis)
  dial.tube(black, [0, 0, -0.047], [0.166, 0.014, 0.166], axis)
  for (let i = -4; i <= 4; i++) {
    const a = Math.PI * i * 0.18
    dial.box(i === 4 ? '#ff6841' : white, [Math.sin(a) * 0.066, Math.cos(a) * 0.066, -0.057],
      [0.006, i % 2 ? 0.009 : 0.015, 0.005], [0, 0, -a])
  }
  const hand = dial.joint(0, 0, -0.059)
  hand.box(yellow, [0, 0.027, 0], [0.006, 0.064, 0.008])
  hand.tube(white, [0, 0, -0.002], [0.019, 0.012, 0.019], axis)
  return hand
}

export function cockpit(model: Model, color: string) {
  const { body } = model
  body.hull(black, [[-0.31, 2.4, 1.13, 0.548], [0.739, 1.841, 0.716, 0.632], [0.921, 1.583, 0.378, 0.737]])
  const panel = body.joint(0, 1.016, 0.724)
  panel.rounded(color, [0, -0.154, 0.013], [1.553, 0.092, 0.101])
  panel.rounded(black, [0, 0.006, 0.028], [1.513, 0.31, 0.067])
  panel.rounded(navy, [0, 0, 0], [1.476, 0.282, 0.061])
  const speedometer = gauge(panel, 0.212)
  const altimeter = gauge(panel, -0.212)
  const horizon = panel.joint(0, 0, -0.051)
  panel.tube('#a4b4bf', [0, 0, -0.035], [0.196, 0.023, 0.196], axis)
  horizon.tube('#59a8cb', [0, 0, 0], [0.175, 0.012, 0.175], axis)
  horizon.box(white, [0, 0, -0.009], [0.165, 0.008, 0.004])
  horizon.box(white, [0, -0.025, -0.008], [0.062, 0.006, 0.004])
  horizon.box(white, [0, 0.025, -0.008], [0.062, 0.006, 0.004])
  panel.box(yellow, [0, 0, -0.071], [0.077, 0.014, 0.009])
  for (const side of [-1, 1]) {
    body.rod(navy, 0.043, [side * 0.735, 1.039, 0.728], [side * 0.582, 2.18, 0.5])
    body.rod(color, 0.024, [side * 0.713, 1.039, 0.728], [side * 0.561, 2.18, 0.5])
    for (const row of [-1, 0, 1]) {
      const light = ['#35d8ab', yellow, '#f96345'][row + 1]
      panel.rounded(light, [side * 0.388, row * 0.041, -0.041], [0.063, 0.018, 0.019])
    }
    panel.tube(black, [side * 0.52, 0, -0.058], [0.108, 0.052, 0.108], axis)
    panel.box(white, [side * 0.52, 0.027, -0.086], [0.009, 0.033, 0.009])
  }

  return (_time: number, _dt: number, speed: number, _turn: number, pose: Pose) => {
    panel.rotation.x = 0.653
    speedometer.rotation.z = -2.26 + Math.min(4.52, Math.abs(speed) * 0.1)
    altimeter.rotation.z = -2.26 + Math.min(4.52, pose.y * 0.063)
    horizon.rotation.z = -(pose.roll ?? 0)
  }
}
