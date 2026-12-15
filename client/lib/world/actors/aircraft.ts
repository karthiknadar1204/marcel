import type { Pose } from '../types'
import { Model, Part, shade, type Triple } from './model'

const cream = '#fff3d3'
const gold = '#ffbe32'
const navy = '#203449'
const glass = '#508ea8'
const steel = '#afcbd1'
const sides = [-1, 1]
const across: Triple = [0, 0, Math.PI / 2]
const forward: Triple = [Math.PI / 2, 0, 0]

function landingGear(body: Part, side: number) {
  const radius = side ? 0.205 : 0.148
  const x = side * 0.746, z = side ? -0.29 : 1.33
  body.rod(navy, 0.078, [x, radius, z], [x * 0.59, 0.854, z - 0.046])
  body.rod(steel, 0.054, [x, radius, z], [x * 0.51, 0.73, z - 0.46])
  const rim = body.joint(x, radius, z)
  rim.tube('#272736', [0, 0, 0], [radius * 2, 0.14, radius * 2], across)
  rim.tube(cream, [0, 0, 0], [radius * 1.26, 0.151, radius * 1.26], across)
  rim.tube(navy, [0, 0, 0], [radius * 0.64, 0.173, radius * 0.64], across)
  rim.box(gold, [0, radius * 0.424, 0], [0.16, 0.047, 0.023])
  return { rim, radius }
}

function airplaneWing(body: Part, side: number, color: string) {
  const root: Triple = [0, 0.928, 0]
  const lift = 0.073
  const tilt: Triple = [0, 0, side * (lift - Math.PI / 2)]
  body.hull(cream, [
    [0, 0.19, 1.48, 0.28], [1.93, 0.136, 1.102, 0.224], [2.27, 0.125, 1.04, 0.212],
  ], root, tilt)
  body.hull(navy, [[2.27, 0.125, 1.04, 0.212], [2.36, 0.119, 1.017, 0.207]], root, tilt)
  body.hull(gold, [[2.36, 0.119, 1.017, 0.207], [2.498, 0.115, 0.98, 0.193]], root, tilt)
  body.hull(color, [
    [2.498, 0.115, 0.98, 0.193], [3.07, 0.105, 0.873, 0.16], [3.249, 0.052, 0.645, 0.132],
  ], root, tilt)
  body.box(navy, [side * 1.502, 1.056, -0.23], [1.31, 0.122, 0.022], [0, -0.054 * side, lift * side])
  body.oval(side > 0 ? '#ff473e' : '#12d9ae', [side * 3.202, 1.164, 0.397], [0.118, 0.101, 0.133])

  const x = side * 1.486
  const axis: Triple = [0, 0, side * 0.043]
  body.tube(navy, [x, 1.111, 0.254], [0.493, 0.013, 0.493], axis)
  body.tube(cream, [x, 1.121, 0.254], [0.341, 0.017, 0.341], axis)
  body.tube(color, [x, 1.133, 0.254], [0.221, 0.013, 0.221], axis)
}

export function plane(model: Model, color: string) {
  const body = model.body
  body.loft(color, [
    [-2.576, 0.087, 0.164, 1.328], [-2.11, 0.233, 0.35, 1.285], [-0.66, 0.88, 0.912, 1.155],
    [0.24, 1.065, 1.107, 1.12], [1.207, 0.965, 0.981, 1.107], [1.719, 0.801, 0.822, 1.119],
  ])
  body.loft(navy, [[1.716, 0.819, 0.835, 1.12], [1.818, 0.755, 0.759, 1.12]])
  body.loft(cream, [[1.818, 0.755, 0.759, 1.12], [1.958, 0.629, 0.628, 1.12]])
  body.tube(navy, [0, 1.12, 1.976], [0.512, 0.051, 0.512], forward)

  body.loft(navy, [[-1.03, 0.43, 0.53, 1.438], [-0.423, 0.818, 1.023, 1.477], [0.26, 0.76, 0.911, 1.492], [0.714, 0.367, 0.373, 1.461]])
  body.loft(glass, [[-0.93, 0.439, 0.502, 1.504], [-0.433, 0.805, 1.011, 1.533], [0.224, 0.754, 0.883, 1.551], [0.61, 0.395, 0.393, 1.539]])
  body.loft(cream, [[0.063, 0.78, 0.959, 1.543], [0.126, 0.78, 0.955, 1.543]])

  body.hull(color, [[1.23, 0.164, 1.027, -2.065], [2.02, 0.123, 0.504, -2.34]])
  body.hull(cream, [[2.02, 0.123, 0.504, -2.34], [2.107, 0.117, 0.446, -2.371]])
  body.hull(gold, [[2.107, 0.117, 0.446, -2.371], [2.206, 0.088, 0.371, -2.413]])
  for (const side of sides) {
    airplaneWing(body, side, color)
    const tilt: Triple = [0, 0, side * -1.48]
    body.hull(cream, [[0, 0.121, 0.724, -2.066], [0.99, 0.071, 0.458, -2.162]], [0, 1.311, 0], tilt)
    body.hull(color, [[0.99, 0.071, 0.458, -2.162], [1.195, 0.061, 0.294, -2.201]], [0, 1.311, 0], tilt)
    body.rod(cream, 0.053, [side * 0.097, 1.362, -2.201], [side * 0.439, 1.243, -0.656])
    for (let i = 0; i < 3; i++) {
      body.rounded(navy, [side * (0.51 - i * 0.011), 1.154, 0.952 + i * 0.136], [0.071, 0.237, 0.068], [-0.28, 0, 0])
    }
  }

  const propeller = body.joint(0, 1.12, 2.058)
  for (const side of sides) {
    propeller.rounded(navy, [0, side * 0.475, 0], [0.138, 0.741, 0.074], [0, 0.309, 0])
    propeller.rounded(gold, [0, side * 0.912, 0], [0.138, 0.146, 0.074], [0, 0.309, 0])
  }
  propeller.oval(color, [0, 0, 0.061], [0.365, 0.365, 0.566])
  const wheels = [-1, 0, 1].map(side => landingGear(body, side))
  return (_time: number, dt: number, speed: number, _turn: number, pose: Pose) => {
    propeller.rotation.z += dt * (8.2 + Math.min(19, Math.abs(speed) * 0.79))
    if (pose.y > 0.05) return
    for (const { rim, radius } of wheels) rim.rotation.x += dt * speed / radius
  }
}

function helicopterSkids(body: Part, side: number) {
  const x = side * 0.811
  for (const z of [-0.72, 0.772]) {
    body.rod(steel, 0.076, [x, 0.094, z], [side * 0.469, 0.713, z])
  }
  body.rod(navy, 0.116, [x, 0.058, -1.254], [x, 0.058, 1.178])
  body.rod(navy, 0.116, [x, 0.058, 1.163], [x, 0.221, 1.487])
  body.rod(gold, 0.117, [x, 0.221, 1.487], [x, 0.285, 1.613])
}

export function helicopter(model: Model, color: string) {
  const body = model.body
  body.loft(color, [
    [-1.42, 0.54, 0.752, 1.177], [-0.641, 1.363, 1.423, 1.186], [0.49, 1.594, 1.622, 1.141],
    [1.347, 1.192, 1.24, 1.01], [1.682, 0.483, 0.453, 0.958],
  ])
  body.loft(navy, [
    [-0.551, 1.434, 1.188, 1.364], [0.481, 1.654, 1.415, 1.357],
    [1.389, 1.27, 1.139, 1.221], [1.759, 0.496, 0.418, 1.116],
  ])
  body.loft(glass, [
    [-0.505, 1.43, 1.152, 1.423], [0.48, 1.674, 1.375, 1.416],
    [1.387, 1.289, 1.121, 1.273], [1.77, 0.501, 0.434, 1.165],
  ])
  body.loft(cream, [[0.311, 1.686, 1.395, 1.414], [0.392, 1.701, 1.414, 1.41]])
  body.rod(navy, 0.059, [0, 2.11, 0.426], [0, 1.811, 1.417])
  body.rod(navy, 0.057, [0, 1.811, 1.417], [0, 1.376, 1.784])
  body.rod(navy, 0.056, [0, 1.376, 1.784], [0, 0.931, 1.784])
  body.rounded(shade(color, 0.74), [0, 1.947, -0.132], [0.97, 0.322, 1.282])
  body.rounded(cream, [0, 2.125, -0.122], [0.694, 0.12, 0.976])
  body.tube(steel, [0, 2.225, 0], [0.18, 0.424, 0.18])
  body.tube(navy, [0, 2.352, 0], [0.35, 0.124, 0.35])
  for (const side of sides) {
    helicopterSkids(body, side)
    body.rod(cream, 0.046, [side * 0.717, 1.343, -0.535], [side * 0.783, 0.913, 0.366])
    body.rod(navy, 0.054, [side * 0.693, 1.657, -0.493], [side * 0.704, 1.068, -0.536])
    body.rounded(steel, [side * 0.79, 0.959, 0.095], [0.079, 0.051, 0.211])
    body.tube(navy, [side * 0.261, 1.956, -0.82], [0.21, 0.163, 0.21], forward)
    body.tube(steel, [side * 0.261, 1.956, -0.931], [0.251, 0.068, 0.251], forward)
    body.tube(navy, [side * 0.261, 1.956, -0.966], [0.18, 0.044, 0.18], forward)
  }
  body.loft(color, [[-3.404, 0.21, 0.262, 1.56], [-2.381, 0.31, 0.403, 1.437], [-1.232, 0.586, 0.713, 1.198]])
  body.loft(gold, [[-2.61, 0.328, 0.398, 1.468], [-2.43, 0.342, 0.423, 1.448]])
  body.hull(color, [[1.043, 0.137, 0.28, -3.34], [1.59, 0.173, 0.593, -3.171], [2.219, 0.126, 0.337, -3.361]])
  body.hull(cream, [[2.219, 0.126, 0.337, -3.361], [2.318, 0.108, 0.307, -3.379]])
  body.oval('#ff5852', [0, 2.32, -3.443], [0.132, 0.114, 0.125])
  body.rounded(cream, [0, 1.423, -2.861], [1.328, 0.067, 0.283])

  const rotor = body.joint(0, 2.429, 0)
  rotor.oval(color, [0, 0.039, 0], [0.446, 0.22, 0.446])
  for (let i = 0; i < 3; i++) {
    const angle = i * Math.PI * 2 / 3
    const tilt: Triple = [0, angle, 0]
    const along = (radius: number, height: number): Triple => [Math.sin(angle) * radius, height, Math.cos(angle) * radius]
    rotor.rounded(navy, along(1.362, 0), [0.209, 0.057, 2.649], tilt)
    rotor.rounded(gold, along(2.791, 0), [0.21, 0.057, 0.214], tilt)
    rotor.box(cream, along(2.514, 0.016), [0.213, 0.039, 0.099], tilt)
  }
  const tail = body.joint(0.218, 1.689, -3.29)
  tail.tube(navy, [-0.104, 0, 0], [0.164, 0.287, 0.164], across)
  tail.tube(gold, [0.054, 0, 0], [0.132, 0.058, 0.132], across)
  for (const side of sides) {
    tail.rounded(navy, [0, side * 0.249, 0], [0.052, 0.456, 0.102])
    tail.box(cream, [0, side * 0.475, 0], [0.054, 0.093, 0.106])
  }
  return (_time: number, dt: number, speed: number) => {
    const spin = dt * (13.2 + Math.min(6, Math.abs(speed) * 0.32))
    rotor.rotation.y += spin
    tail.rotation.x += spin * 1.57
  }
}
