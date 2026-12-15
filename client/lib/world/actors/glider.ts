import { Euler, Quaternion, Vector3 } from 'three'
import type { Model, Part, Triple } from './model'

const teal = '#19c8ba'
const navy = '#22344a'
const yellow = '#ffc743'
const canvas = '#fff6d9'
const grip = 1.153

function rod(body: Part, color: string, diameter: number, from: Triple, to: Triple) {
  const start = new Vector3(...from)
  const direction = new Vector3(...to).sub(start)
  const center = start.addScaledVector(direction, 0.5)
  const length = direction.length()
  const rotation = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), direction.normalize())
  const { x, y, z } = new Euler().setFromQuaternion(rotation)
  body.tube(color, center.toArray(), [diameter, length, diameter], [x, y, z])
}

function point(side: number, span: number, chord: number): Triple {
  const front = 1.4 - 2.16 * span
  const rear = -0.8 - 0.57 * span - 0.17 * Math.sin(Math.PI * span)
  const camber = (0.172 + 0.14 * Math.sin(Math.PI * span)) * Math.sin(Math.PI * chord)
  return [side * 2.44 * span, 2.415 - 0.245 * span - 0.15 * chord + camber, front + chord * (rear - front)]
}

function wing(body: Part, side: number, color: string) {
  const spans = [0, 0.145, 0.445, 0.64, 0.71, 0.93, 1]
  const chords = [0, 0.113, 0.192, 0.52, 0.824, 0.936, 1]
  const field = [color, canvas, yellow, canvas, color, navy]
  for (let i = 0; i < spans.length - 1; i++) {
    const [inside, outside] = [spans[i], spans[i + 1]]
    const colors = [navy, yellow, field[i], field[i], teal, navy]
    for (const [j, ink] of colors.entries()) {
      const front = chords[j], back = chords[j + 1]
      body.panel(ink, point(side, inside, front), point(side, outside, front),
        point(side, outside, back), point(side, inside, back))
    }
  }

  const tip = point(side, 1, 0)
  const tail = point(side, 1, 1)
  rod(body, navy, 0.067, point(side, 0, 0), tip)
  rod(body, teal, 0.058, tip, tail)
  body.panel(color, tip, tail, [side * 2.53, 2.365, -1.36], [side * 2.52, 2.4, -1.14])

  const streamer = body.joint(...tail)
  streamer.panel(yellow, [-0.05, 0, 0], [0.05, 0, 0], [0.055, -0.082, -0.284], [-0.055, -0.082, -0.284])
  const end = streamer.joint(0, -0.082, -0.284)
  end.panel(color, [-0.055, 0, 0], [0.055, 0, 0], [0.037, 0, -0.242], [-0.037, 0, -0.319])
  return { streamer, end, side }
}

function frame(body: Part) {
  rod(body, navy, 0.07, [0, 2.235, -0.95], [0, 2.401, 1.44])
  rod(body, navy, 0.045, [-0.58, grip, 0.541], [0.58, grip, 0.541])
  body.oval(yellow, [0, 2.424, 1.387], [0.237, 0.115, 0.241])
  body.rounded(navy, [0, 1.01, -0.148], [0.355, 0.374, 0.154], [0.13, 0, 0])
  body.rounded(yellow, [0, 1.044, -0.233], [0.194, 0.047, 0.046], [0.13, 0, 0])
  for (const side of [-1, 1]) {
    const base: Triple = [side * 0.545, grip, 0.541]
    rod(body, '#bcd2d5', 0.043, base, [0, 2.335, 0.533])
    rod(body, navy, 0.014, base, point(side, 0.78, 0))
    rod(body, navy, 0.025, [0, 2.256, -0.42], [side * 0.125, 1.119, -0.192])
    rod(body, yellow, 0.067, [side * 0.159, grip, 0.541], [side * 0.407, grip, 0.541])
    body.oval(teal, base, [0.094, 0.095, 0.091])
  }
}

export function glide(model: Model, color: string) {
  const { body } = model
  const tips = [-1, 1].map(side => wing(body, side, color))
  frame(body)

  return (time: number, _dt: number, speed: number, turn: number) => {
    const bank = -turn * 0.206 + Math.sin(time * 1.53) * 0.018
    body.rotation.z = bank
    body.position.x = grip * Math.sin(bank)
    body.position.y = grip * (1 - Math.cos(bank)) + 0.012 * Math.sin(time * 2.3)
    for (const { streamer, end, side } of tips) {
      const wave = time * 10.9 + side
      streamer.rotation.x = 0.12 + 0.018 * Math.abs(speed) + Math.sin(wave) * 0.25
      end.rotation.x = -0.19 + Math.sin(wave - 1.75) * 0.52
    }
  }
}
