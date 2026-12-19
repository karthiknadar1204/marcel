import { MathUtils } from 'three'
import { atSea } from '../geography'
import type { Pose } from '../types'
import { helicopter, plane } from './aircraft'
import { cockpit } from './cockpit'
import { glide } from './glider'
import { carDetails } from './garage'
import { Model, Part, shade } from './model'
import { surf } from './surf'

const tire = '#1d2232'
const chrome = '#ccdce6'
const cream = '#fff7e5'
const seat = '#463c50'
const glass = '#6bb9c8'
const sides = [-1, 1]
const axis: [number, number, number] = [0, 0, Math.PI * 0.5]

function steeringWheel(body: Part) {
  body.tube(tire, [0, 0.833, 0.327], [0.071, 0.324, 0.071], [-1.18, 0, 0])
  body.tube(seat, [0, 0.903, 0.179], [0.321, 0.051, 0.321], [-1.18, 0, 0])
  body.tube(chrome, [0, 0.915, 0.15], [0.127, 0.016, 0.127], [-1.18, 0, 0])
}

function bodywork(body: Part, color: string) {
  const { trim } = carDetails(color)
  if (trim === 'sprint') {
    for (const side of sides) body.box(tire, [side * 0.517, 0.862, -1.56], [0.056, 0.248, 0.111])
    body.rounded(tire, [0, 1.004, -1.566], [1.611, 0.063, 0.28], [-0.063, 0, 0])
    for (const side of sides) body.box(color, [side * 0.798, 1.012, -1.568], [0.043, 0.132, 0.309])
  }
  if (trim === 'rally') {
    for (const side of sides) {
      body.rounded(tire, [side * 0.644, 1.243, -0.636], [0.061, 1.079, 0.073], [-0.154, 0, 0])
      body.rounded(tire, [side * 0.644, 1.36, 0.358], [0.061, 0.934, 0.068], [-0.277, 0, 0])
      body.rounded(tire, [side * 0.237, 0.57, 1.8], [0.223, 0.219, 0.08])
      body.tube('#ffee91', [side * 0.237, 0.57, 1.852], [0.191, 0.038, 0.191], [Math.PI / 2, 0, 0])
    }
    body.rounded(cream, [0, 1.786, -0.16], [1.437, 0.108, 1.13])
    body.rounded(tire, [0, 1.862, -0.23], [1.211, 0.064, 0.741])
    body.oval(color, [0, 1.918, -0.23], [0.873, 0.231, 0.542])
  }
  if (trim === 'cab') {
    for (const side of sides) {
      body.rod(tire, 0.05, [side * 0.606, 0.915, -0.78], [side * 0.565, 1.779, -0.695])
      body.rod(tire, 0.05, [side * 0.606, 1.005, 0.38], [side * 0.565, 1.779, 0.134])
      for (let i = 0; i < 9; i++) {
        body.box(i % 2 ? tire : cream, [side * 0.804, 0.645, i * 0.124 - 0.527], [0.017, 0.095, 0.125])
      }
    }
    body.rounded(tire, [0, 1.784, -0.261], [1.349, 0.098, 1.163])
    body.rounded(cream, [0, 1.91, -0.242], [0.546, 0.177, 0.212])
    for (let i = -2; i <= 2; i++) body.box(tire, [i * 0.079, 1.91, -0.242], [0.043, 0.078, 0.219])
  }
}

function car(model: Model, color: string) {
  const body = model.body
  bodywork(body, color)
  const wheels: Part[] = []
  const trim = shade(color, 0.56)
  body.hull(tire, [[0.166, 1.37, 3.14, 0], [0.24, 1.567, 3.451, 0]])
  body.hull(color, [
    [0.239, 1.52, 3.362, 0], [0.393, 1.633, 3.517, 0], [0.588, 1.594, 3.461, 0],
  ])
  body.rounded(cream, [0, 0.556, 0], [1.617, 0.053, 3.481])
  body.rounded(color, [0, 0.639, 1.03], [1.61, 0.252, 1.325], [0.084, 0, 0])
  body.rounded(color, [0, 0.663, -1.22], [1.596, 0.223, 1.013])
  body.rounded(seat, [0, 0.573, -0.169], [1.24, 0.103, 1.298])
  body.rounded(tire, [0, 0.719, -0.601], [0.604, 0.554, 0.17], [-0.127, 0, 0])
  body.rounded(seat, [0, 0.836, -0.587], [0.537, 0.314, 0.166], [-0.127, 0, 0])
  body.rounded(tire, [0, 0.755, 0.423], [1.364, 0.112, 0.219])
  steeringWheel(body)
  body.rounded(glass, [0, 0.892, 0.428], [1.337, 0.218, 0.041], [-0.427, 0, 0])
  body.rounded(chrome, [0, 0.995, 0.385], [1.361, 0.035, 0.04])
  body.rounded(tire, [0, 0.978, -0.786], [1.011, 0.074, 0.08])

  body.rounded(tire, [0, 0.409, 1.743], [0.709, 0.119, 0.055])
  body.rounded(cream, [0, 0.302, 1.691], [1.164, 0.058, 0.135])
  body.rounded(cream, [0, 0.325, -1.683], [1.16, 0.061, 0.166])
  body.rounded(tire, [0, 0.468, -1.725], [1.19, 0.167, 0.08])
  body.rounded(cream, [0, 0.473, -1.776], [0.326, 0.106, 0.025])
  body.box(trim, [0, 0.472, -1.79], [0.198, 0.036, 0.018])

  for (const side of sides) {
    body.rounded(color, [0.715 * side, 0.646, -0.155], [0.156, 0.167, 1.341])
    body.rounded(cream, [0.785 * side, 0.66, -0.369], [0.043, 0.048, 0.18])
    body.rounded(chrome, [0.666 * side, 0.876, 0.44], [0.051, 0.321, 0.044], [-0.427, 0, 0])
    body.rounded(tire, [0.465 * side, 0.831, -0.786], [0.076, 0.345, 0.08])
    body.rounded(trim, [0.777 * side, 0.806, 0.352], [0.213, 0.095, 0.095])
    body.rounded(glass, [0.809 * side, 0.809, 0.304], [0.115, 0.068, 0.02])
    body.rounded(cream, [0.139 * side, 0.765, 1.049], [0.167, 0.024, 1.23], [0.084, 0, 0])
    body.rounded(cream, [0.139 * side, 0.775, -1.22], [0.167, 0.018, 0.989])
    body.rounded(cream, [0.139 * side, 0.631, -1.714], [0.167, 0.183, 0.013])
    body.tube(chrome, [0.542 * side, 0.578, 1.647], [0.241, 0.14, 0.241], [Math.PI / 2, 0, 0])
    body.tube('#fff3a9', [0.542 * side, 0.578, 1.72], [0.186, 0.018, 0.186], [Math.PI / 2, 0, 0])
    body.rounded('#ff413c', [0.424 * side, 0.471, -1.769], [0.269, 0.096, 0.022])
    body.tube(chrome, [0.432 * side, 0.236, -1.65], [0.154, 0.264, 0.154], [Math.PI / 2, 0, 0])
    body.tube(tire, [0.432 * side, 0.236, -1.784], [0.118, 0.016, 0.118], [Math.PI / 2, 0, 0])

    for (const z of [-1.048, 1.077]) {
      const rim = body.joint(0.749 * side, 0.322, z)
      wheels.push(rim)
      rim.tube(tire, [0, 0, 0], [0.644, 0.226, 0.644], axis)
      rim.tube(chrome, [0.111 * side, 0, 0], [0.422, 0.028, 0.422], axis)
      rim.tube(seat, [0.126 * side, 0, 0], [0.364, 0.014, 0.364], axis)
      for (const angle of [0, Math.PI / 3, 2 * Math.PI / 3]) {
        rim.box(cream, [0.139 * side, 0, 0], [0.023, 0.048, 0.373], [angle, 0, 0])
      }
      rim.tube(color, [0.149 * side, 0, 0], [0.127, 0.024, 0.127], axis)
    }
  }

  const floats = sides.map(side => {
    const pontoon = body.joint(side * 0.77, 0.23, 0)
    pontoon.rounded(tire, [0, 0, 0], [0.51, 0.42, 3.29])
    pontoon.rounded(color, [0, 0.058, 0], [0.53, 0.25, 3.13])
    for (const z of [-0.58, 0.58]) pontoon.rounded(cream, [0, 0.072, z], [0.55, 0.299, 0.15])
    return pontoon
  })
  let extension = 0
  return (time: number, dt: number, speed: number, turn: number, pose: Pose) => {
    extension = MathUtils.damp(extension, atSea(pose) ? 1 : 0, 15, dt)
    for (const [i, pontoon] of floats.entries()) {
      pontoon.scale.setScalar(Math.max(0.001, extension))
      pontoon.position.x = sides[i] * (0.77 + extension * 0.26)
    }
    for (const wheel of wheels) {
      wheel.position.y = 0.322 + extension * 0.057
      wheel.rotation.x += dt * speed / 0.322
      if (wheel.position.z > 0) wheel.rotation.set(wheel.rotation.x, turn * 0.347, 0, 'YXZ')
    }
    body.rotation.z = -turn * Math.min(0.035, Math.abs(speed) * 0.004)
    body.position.y = Math.sin(time * 13) * Math.min(0.008, Math.abs(speed) * 0.001)
  }
}

function board(model: Model, color: string) {
  const body = model.body
  body.rounded('#efb377', [0, 0.101, 0], [0.319, 0.04, 0.822])
  body.rounded(tire, [0, 0.123, 0], [0.321, 0.015, 0.823])
  const axles = sides.map(side => {
    body.rounded(color, [0, 0.151, side * 0.449], [0.314, 0.04, 0.159], [-side * 0.41, 0, 0])
    const axle = body.joint(0, 0.051, 0.316 * side)
    axle.tube(chrome, [0, 0, 0], [0.039, 0.305, 0.039], axis)
    for (const edge of sides) {
      axle.tube('#ffbb42', [edge * 0.151, 0, 0], [0.101, 0.065, 0.101], axis)
      axle.tube(tire, [edge * 0.184, 0, 0], [0.043, 0.008, 0.043], axis)
    }
    return axle
  })

  return (_time: number, dt: number, speed: number, turn: number) => {
    for (const axle of axles) axle.rotation.x += dt * speed / 0.051
    body.rotation.z = -turn * 0.1
  }
}

function boat(model: Model, color: string) {
  const body = model.body
  body.hull(cream, [
    [-0.31, 0.366, 2.893, -0.086], [0.024, 1.295, 3.295, 0], [0.265, 1.521, 3.693, 0.11],
  ])
  body.hull(color, [[0.261, 1.521, 3.693, 0.11], [0.398, 1.562, 3.723, 0.119]])
  body.hull(cream, [[0.396, 1.579, 3.738, 0.124], [0.446, 1.554, 3.704, 0.12]])
  body.rounded('#bf7350', [0, 0.448, -0.256], [1.17, 0.042, 2.394])
  body.rounded(color, [0, 0.541, 1.129], [1.274, 0.252, 1.158], [-0.07, 0, 0])
  body.rounded(cream, [0, 0.638, 1.131], [0.141, 0.089, 1.159], [-0.07, 0, 0])
  body.rounded(cream, [0, 0.678, -0.605], [0.913, 0.392, 0.176])
  body.rounded(cream, [0, 0.651, 0.412], [0.907, 0.41, 0.327])
  body.rounded(glass, [0, 0.895, 0.471], [0.814, 0.28, 0.064], [-0.416, 0, 0])
  steeringWheel(body)
  body.rounded(tire, [0, 0.236, -1.751], [0.391, 0.91, 0.458])
  body.rounded(color, [0, 0.631, -1.751], [0.403, 0.052, 0.469])
  for (const side of sides) {
    body.rounded(chrome, [0.631 * side, 0.491, -0.25], [0.091, 0.079, 2.342])
    body.tube(cream, [0.753 * side, 0.335, -0.86], [0.33, 0.096, 0.33], axis)
    body.tube(color, [0.788 * side, 0.335, -0.86], [0.182, 0.051, 0.182], axis)
  }
  const wake = body.joint(0, 0, -1.08)
  for (const side of sides) {
    for (let i = 0; i < 8; i++) {
      wake.oval(i % 3 === 1 ? '#92f0e8' : '#dffef7',
        [side * (0.621 + i * 0.201), 0.038, -i * 0.431],
        [0.211 + 0.033 * (i % 3), 0.037, 0.475], [0, -0.44 * side, 0])
    }
  }
  return (time: number, _dt: number, speed: number, turn: number) => {
    const power = MathUtils.clamp(Math.abs(speed) / 10, 0, 1)
    body.position.y = 0.03 * Math.sin(time * 2.4)
    body.rotation.x = -power * 0.046 + Math.sin(time * 2.6) * 0.022
    body.rotation.z = Math.cos(time * 1.77) * 0.024 - turn * 0.085
    wake.rotation.set(-body.rotation.x, 0, -body.rotation.z)
    wake.position.y = -body.position.y - 1.08 * body.rotation.x
    wake.scale.set(power, 1, power * (1 + 0.083 * Math.sin(time * 12)))
  }
}

const rides = {
  car: { assemble: car, radius: 2.4 },
  skate: { assemble: board, radius: 2.4 },
  boat: { assemble: boat, radius: 6 },
  glide: { assemble: glide, radius: 4.3 },
  surf: { assemble: surf, radius: 3.6 },
  helicopter: { assemble: helicopter, radius: 4.75 },
  plane: { assemble: plane, radius: 4.1 },
  cockpit: { assemble: cockpit, radius: 2.5 },
}

export function vehicle(mode: Exclude<Pose['mode'], 'walk'> | 'cockpit', color: string) {
  const model = new Model()
  const { assemble, radius } = rides[mode]
  const animate = assemble(model, color)
  return { ...model.build(radius), animate }
}
