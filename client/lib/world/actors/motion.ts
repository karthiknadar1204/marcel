import { MathUtils } from 'three'
import type { Pose } from '../types'
import type { Avatar } from './avatar'

const { sin, cos, atan2, acos, abs, min, hypot } = Math
const { damp, clamp, smoothstep } = MathUtils

function hang(actor: Avatar, t: number, turn: number) {
  const { hips, chest, head, legs } = actor
  hips.position.set(0.009 * sin(t * 1.54), 0.767, 0)
  hips.rotation.set(0, 0, -0.082 * turn)
  chest.rotation.set(0.129 + 0.012 * sin(t * 2.3), 0, 0)
  head.rotation.set(0.04 + 0.04 * sin(t * 1.83), 0.31 * turn, -0.037 * turn)
  for (const { side, shoulder, elbow, thigh, knee, ankle } of legs) {
    shoulder.rotation.set(-1.42, 0, side * 0.02)
    elbow.rotation.set(-0.5, 0, -side * 0.02)
    thigh.rotation.set(-0.17 + side * 0.155 + 0.095 * sin(2.9 * t + side), 0, side * 0.107)
    knee.rotation.set(0.72 + 0.095 * sin(3.4 * t + side), 0, 0)
    ankle.rotation.set(-0.32, side * 0.087, -thigh.rotation.z)
  }
}

function balance(actor: Avatar, t: number, turn: number, surfing: boolean, tuck: number) {
  const { hips, chest, head, legs } = actor
  const sway = sin(t * 3.72)
  const bend = (surfing ? 0.472 : 0.657) + 0.095 * sway + 0.107 * abs(turn) + 0.24 * tuck
  const spread = surfing ? 0.409 : 0.263
  const ankleY = surfing ? 0.185 : 0.247
  const drop = 0.66 * cos(bend) * (cos(spread) * cos(bend) ** 2 + sin(bend) ** 2)
  hips.position.set(0, ankleY + drop, surfing ? -0.065 : 0)
  hips.rotation.set(0, -1.48, 0)
  chest.rotation.set(0.12 + turn * 0.31 + 0.043 * sway, 0.546, 0.082 * cos(3.14 * t))
  head.rotation.set(-0.084, 0.866 + 0.27 * turn, 0.128 * turn)

  for (const { side, shoulder, elbow, thigh, knee, ankle } of legs) {
    thigh.rotation.set(-bend, 0, side * spread)
    knee.rotation.set(bend * 2, 0, 0)
    ankle.rotation.set(-bend, side * 0.181, -thigh.rotation.z)
    shoulder.rotation.set(-0.282 + sway * 0.14, 0, side * 1.236 + 0.17 * sway + turn * 0.366)
    elbow.rotation.set(-0.313 + side * 0.08 * sway, 0, side * (0.091 + 0.195 * sin(3.27 * t)))
  }
}

export class Motion {
  private stride = 0
  private walking = 0
  private pace = 0
  private running = 0
  private dancing = 0
  private waving = 0
  private cheering = 0
  private jumping = 0
  private sitting = 0
  private travelling = 0
  private airborne = 0
  private landing = 0
  private acceleration = 0
  private lastSpeed = 0
  private previous?: Pose['mode']

  animate(actor: Avatar, pose: Pose, t: number, dt: number, turn: number, jump: number) {
    const { speed, mode, emote } = pose
    const { hips, chest, head, legs, eyes, brows, smile } = actor
    const drive = mode === 'car' || mode === 'boat'
    const skate = mode === 'skate'
    const free = mode === 'walk' || skate
    const idle = mode === 'walk' && abs(speed) < 0.3

    if (mode !== this.previous) {
      this.airborne = this.landing = this.acceleration = 0
      this.lastSpeed = speed
      this.previous = mode
    }
    const impulse = (speed - this.lastSpeed) / Math.max(dt, 0.001)
    this.acceleration = damp(this.acceleration, clamp(impulse / 18, -1, 1), 10, dt)
    this.lastSpeed = speed
    this.landing = damp(this.landing, 0, 11, dt)
    if (jump > 0.05) this.airborne = min(1, this.airborne + dt * 2)
    else if (this.airborne) {
      this.landing = this.airborne
      this.airborne = 0
    }
    this.travelling = damp(this.travelling, min(1, abs(speed) * 0.33), 16, dt)
    this.walking = damp(this.walking, mode === 'walk' ? min(1, abs(speed) * 0.57) : 0, 17, dt)
    this.jumping = damp(this.jumping, mode === 'walk' && jump > 0.045 ? 1 : 0, 18, dt)
    this.dancing = damp(this.dancing, idle && emote === 'dance' ? 1 : 0, 12, dt)
    this.waving = damp(this.waving, free && emote === 'wave' ? 1 : 0, 15, dt)
    this.cheering = damp(this.cheering, free && emote === 'cheer' ? 1 : 0, 15, dt)
    this.sitting = damp(this.sitting, idle && emote === 'sit' ? 1 : 0, 13, dt)
    this.pace = damp(this.pace, smoothstep(speed, 1.3, 4.3), 11, dt)
    this.running = damp(this.running, smoothstep(speed, 4.3, 8), 10, dt)

    const expression = this.waving + this.cheering + this.dancing * 0.45
    const blink = Math.max(0, cos(1.75 * t + 0.54 * sin(t * 0.68) + 1.1)) ** 640
    eyes.scale.y = (1 - 0.91 * blink) * (1 - this.cheering * 0.32)
    brows.position.y = 0.048 + 0.017 * expression + 0.01 * this.jumping - 0.008 * this.landing
    brows.rotation.z = 0.06 * this.waving + 0.045 * turn
    smile.scale.set(1 + 0.36 * expression, 1 + 1.49 * expression + 0.45 * this.jumping, 1)
    if (mode === 'glide') return hang(actor, t, turn)
    if (mode === 'surf' || (skate && jump > 0.045)) return balance(actor, t, turn, !skate, this.airborne + this.landing)

    const { dancing, waving, cheering, jumping, sitting, travelling, running: run, pace } = this
    const walk = this.walking * (1 - jumping)
    const stance = 0.54 - 0.14 * pace - 0.14 * run
    const reach = 0.235 + 0.12 * pace + 0.04 * run
    if (mode === 'walk') this.stride = (this.stride + dt * abs(speed) * stance / (2 * reach)) % 1
    const step = (this.stride + 0.5 - Math.max(0, stance - 0.5) * 0.5) % 0.5
    const extension = cos(Math.PI * min(1, step / min(0.5, stance)))
    const suspension = step > stance ? sin(Math.PI * (step - stance) / (0.5 - stance)) ** 2 : 0
    const stride = (this.stride - stance * 0.5) * Math.PI * 2
    const swing = -sin(stride) * walk
    const bounce = sin(9 * t)
    const dance = sin(4.5 * t) * dancing
    const push = skate ? travelling * clamp(0.22 + this.acceleration, 0, 1) * sin(5.9 * t) : 0
    const breath = sin(2.46 * t)
    const hop = cheering * Math.max(0, bounce)
    const flight = suspension * smoothstep(0.5 - stance, 0, 0.24) * 0.142 * walk
    const brake = mode === 'walk' ? Math.max(0, -this.acceleration) : 0
    const hipsY = 0.767 - (extension * reach * walk) ** 2 * 0.88 + flight - 0.045 * brake
      - (0.036 + 0.011 * bounce) * dancing - 0.115 * this.landing
      - sitting * 0.65 + hop * 0.075 + (skate ? 0.092 - abs(push) * 0.044 : 0)

    hips.position.set(0.049 * dance + 0.024 * walk * cos(stride), drive ? 0.54 - this.landing * 0.05 : hipsY, drive ? -0.345 : 0)
    hips.rotation.set(0, skate ? -1.31 : -0.085 * swing, 0)
    chest.rotation.set(
      drive ? -0.035 - 0.085 * this.acceleration + 0.09 * this.landing
        : (0.067 + 0.167 * run + 0.1 * this.acceleration) * walk - 0.09 * brake + 0.058 * dancing * bounce
          - 0.17 * sitting + 0.016 * breath + 0.086 * jumping + 0.19 * this.landing,
      skate ? 0.47 + 0.084 * push : 0.218 * swing + 0.47 * dance,
      -dance * 0.18 - 0.05 * waving - 0.048 * walk * cos(stride) - (0.12 + 0.07 * run) * turn * travelling,
    )
    head.rotation.set(
      -0.82 * chest.rotation.x + 0.023 * sin(t * 1.83) - hop * 0.16,
      (skate ? 0.795 : 0) - chest.rotation.y * 0.61 + 0.155 * sin(1.22 * t) * (1 - travelling) + turn * 0.27,
      dance * 0.136 - waving * 0.071 - chest.rotation.z * 0.42,
    )

    for (const { side, shoulder, elbow, thigh, knee, ankle } of legs) {
      const phase = (this.stride + (side < 0 ? 0.5 : 0)) % 1
      const recovery = Math.max(0, (phase - stance) / (1 - stance))
      const lift = sin(recovery * Math.PI) * walk
      const strideX = phase <= stance ? 1 - 2 * phase / stance : -cos(recovery * Math.PI)
      const pushFoot = skate && side < 0
      const forward = reach * strideX * walk + (skate ? side * 0.121 : 0) + jumping * side * 0.144 + sitting * 0.63
      const height = 0.112 + lift * (0.15 + 0.125 * run) + jumping * (0.17 + 0.076 * side)
        + (skate ? 0.134 : 0) - (pushFoot ? 0.088 * abs(push) : 0)
      const drop = hipsY - height
      const bend = acos(min(1, hypot(drop, forward) / 0.66))
      const angle = -atan2(forward, drop) - bend
      thigh.rotation.x = drive ? -1.602 : angle
      thigh.rotation.z = drive ? side * 0.177 : side * (0.083 * dancing + 0.33 * sitting + (skate ? 0.37 : 0))
      knee.rotation.x = drive ? 0.812 : bend * 2
      ankle.rotation.set(drive ? 0.56 : -angle - bend * 2 + (0.24 + 0.32 * run) * lift - 0.96 * sitting, skate ? side * 0.275 : 0, -thigh.rotation.z)

      const wave = side < 0 ? waving : 0
      const raise = wave + cheering
      const sway = dance * side
      shoulder.rotation.x = drive ? -1.365 : swing * side * (0.61 + 0.264 * run) + 0.112 - 0.37 * dance - 0.39 * sitting
      shoulder.rotation.z = drive ? -side * 0.18 : side * (0.102 + breath * 0.018 + jumping * 0.79 + 0.154 * walk
        + 2.31 * raise + 0.583 * dancing + 0.415 * sway + (skate ? 0.629 + push * side * 0.129 : 0))
      elbow.rotation.x = drive ? -0.383 : -0.18 - walk * (0.395 + 0.529 * run) - 0.72 * jumping - 0.745 * dancing - 0.976 * sitting
      elbow.rotation.z = drive ? -side * 0.101 : side * (raise * 0.439 + wave * 0.61 * sin(t * 12) + 0.488 * sway + hop * 0.2)
    }
  }
}
