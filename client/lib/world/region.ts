import type { Obstacle } from "./types"

function block(name: string, color: string, x1: number, x2: number, z1: number, z2: number) {
  return { name, color, x: (x1 + x2) / 2, z: (z1 + z2) / 2, w: x2 - x1, d: z2 - z1 }
}

export const downtown = block("Downtown", "#bac2c9", -460, -184, -165, 155)
export const alpine = block("Pine Harbor", "#74ab83", -222, 204, -460, -223)
export const desert = block("Copper Canyon", "#df9b63", 284, 459, -360, 360)
export const marina = block("Sunset Keys", "#eec98c", -202, 196, 225, 430)
export const northwest = block("Wind Point", "#90bb84", -376, -296, -355, -285)
export const southwest = block("Sail Rock", "#e4c795", -376, -296, 285, 355)

export const regions = [downtown, alpine, desert, marina, northwest, southwest]

function east(z: number, from: number, to: number) {
  return { x: (from + to) / 2, z, w: to - from, d: 12 }
}

function south(x: number, from: number, to: number) {
  return { x, z: (from + to) / 2, w: 12, d: to - from }
}

export const highways = [
  east(-320, -342, 376), east(320, -342, 376), south(-336, -326, 326), south(370, -326, 326),
  east(-31, -436, -68), south(0, -326, -68), south(165, -326, -89), south(165, 89, 326),
  east(-112, -428, -238), east(96, -428, -238), east(36, -428, -238),
  south(-422, -118, 102), south(-244, -118, 102),
  south(-158, -421, -314), east(-415, -164, 112), south(106, -421, -314),
  south(-145, 263, 390), south(99, 263, 390), east(269, -151, 105), east(384, -151, 105),
  east(-170, 306, 376), south(312, -176, 190), east(184, 306, 376),
]

export const bridges = [
  east(-31, -184, -70), south(0, -223, -70), south(165, -223, -91), south(165, 91, 225),
  east(-320, -296, -222), east(-320, 204, 284), east(320, -296, -202), east(320, 196, 284),
  south(-336, -285, -165), south(-336, 155, 285),
]

export const destinations = [
  { name: downtown.name, x: -336, z: 12, yaw: Math.PI },
  { name: alpine.name, x: 0, z: -302, yaw: Math.PI },
  { name: desert.name, x: 370, z: 112, yaw: Math.PI },
  { name: marina.name, x: 91, z: 320, yaw: -Math.PI / 2 },
  { name: northwest.name, x: -336, z: -307, yaw: Math.PI },
  { name: southwest.name, x: -336, z: 307, yaw: 0 },
]

export function inside(area: Obstacle, x: number, z: number, r: number) {
  return Math.abs(x - area.x) <= area.w / 2 - r && Math.abs(z - area.z) <= area.d / 2 - r
}

export function regionalLand(x: number, z: number, r: number) {
  for (const region of regions) if (inside(region, x, z, r)) return true
  for (const span of bridges) {
    const horizontal = span.w > span.d
    const along = horizontal ? Math.abs(x - span.x) : Math.abs(z - span.z)
    const across = horizontal ? Math.abs(z - span.z) : Math.abs(x - span.x)
    if (along <= Math.max(span.w, span.d) / 2 + 3 && across <= 5.74 - r) return true
  }
  return false
}

export function deckHeight(length: number, distance: number) {
  const t = Math.min(1, Math.max(0, distance / Math.min(54, length * 0.395)))
  return 6.6 * t * t * (3 - 2 * t)
}

export function regionalHeight(x: number, z: number) {
  for (const span of bridges) {
    if (!inside(span, x, z, -3)) continue
    const length = Math.max(span.w, span.d)
    return deckHeight(length, length / 2 - Math.abs(span.w > span.d ? x - span.x : z - span.z))
  }
  return 0
}

export function underBridge(x: number, z: number) {
  if (regionalHeight(x, z) < 4.95) return false
  for (const span of bridges) {
    if (!inside(span, x, z, -3)) continue
    const distance = span.w > span.d ? Math.abs(x - span.x) : Math.abs(z - span.z)
    return distance < Math.max(span.w, span.d) * 0.24 - 3.5
  }
  return false
}
