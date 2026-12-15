import { Group } from "three"
import { bench } from "../promenade"
import { Batch, randomSequence } from "../shapes"
import { type Site, cream, iron, honey, coral, teal, onRoad } from "./site"

const bark = "#87492e"
const slate = "#324758"
const snow = "#f8f4df"
const spruce = ["#255745", "#287461", "#659d6f", "#297260"]
const roofs = [teal, "#3e6081", "#9e403c", "#284d46"]

function pine(site: Site, x: number, z: number, height: number, color: number) {
  const { b, ground } = site
  b.box(x, 0.19 * height, z, 0.49, height * 0.38, 0.51, bark)
  for (let i = 0; i < 3; i++) {
    const width = height * (0.55 - 0.1 * i)
    b.shape("cone", x, height * (0.41 + 0.19 * i), z, width, height * 0.5, width,
      i === 2 && z < -365 ? snow : spruce[(color + i) % 4], i * 0.19)
  }
  site.block(x, z, 0.47, 0.47, height * 0.6)
  ground.shade(x + 0.29 * height, z - 0.29 * height, height * 0.285, height * 0.272)
}

function chalet(site: Site, x: number, z: number, dir: number, color: string) {
  const { b } = site
  b.place(x, 0, z, dir > 0 ? 0 : Math.PI)
  b.box(0, 0.31, 0, 10, 0.63, 9.86, slate)
  b.box(0, 2.26, 0, 9.59, 3.52, 9.56, bark)
  for (let i = 1; i < 8; i++) b.box(0, i * 0.43 + 0.46, 0, 9.65, 0.09, 9.62, "#bc7750")
  for (let i = 0; i < 7; i++) b.box(0, 4.24 + i * 0.54, 0, 9.34 - i * 1.36, 0.56, 9.6, "#c2824b")
  for (const side of [-1, 1]) {
    b.box(side * 2.81, 5.68, 0, 7.31, 0.61, 11.64, color, 0, -0.706 * side)
    b.box(side * 2.81, 5.69, 5.84, 7.33, 0.41, 0.16, cream, 0, -0.706 * side)
    b.box(side * 3.16, 2.24, 0, 2.31, 2.02, 9.78, slate)
    b.shape("glow", side * 3.16, 2.24, 0, 1.94, 1.67, 9.81, "#ffcc77")
    b.box(side * 3.16, 2.24, 0, 0.12, 1.93, 9.86, bark)
    b.box(side * 3.16, 2.24, 0, 2.11, 0.16, 9.84, bark)
  }
  b.box(0, 1.43, 4.91, 1.73, 2.86, 0.29, color)
  b.box(0.57, 1.19, 5.08, 0.14, 0.15, 0.14, honey)
  b.box(0, 5.31, 0, 1.69, 1.69, 9.66, slate, 0, Math.PI / 4)
  b.shape("glow", 0, 5.31, 0, 1.18, 1.18, 9.74, "#ffd78c", 0, Math.PI / 4)
  b.box(3.03, 5.9, -2.28, 1.23, 4.62, 1.16, "#985440")
  b.box(3.03, 8.28, -2.28, 1.58, 0.41, 1.36, slate)
  b.place(0, 0, 0, 0)
  site.block(x, z, 10.08, 10.16, 6.41)
}

function lodge(site: Site) {
  const { b, signs } = site
  b.box(0, 4.08, -353, 38, 8.2, 15, "#ae6341")
  b.box(0, 4.65, -353, 38.53, 0.45, 15.6, bark)
  b.box(0, 8.48, -353, 39.76, 0.91, 16.49, slate)
  for (const side of [-1, 1]) {
    b.box(0, 10.86, -353 + 4.49 * side, 40, 0.64, 10.54, teal, 0, 0, side * 0.49)
    for (let i = 0; i < 3; i++) {
      const x = side * (8.4 + i * 4.3)
      b.box(x, 4.74, -353, 3.09, 6.32, 15.21, iron)
      for (const y of [2.48, 6.36]) {
        b.shape("glow", x, y, -353, 2.69, 2.41, 15.26, "#ffd799")
        b.box(x, y, -353, 0.16, 2.56, 15.43, bark)
      }
    }
    b.box(side * 11.9, 4.57, -344.24, 14.8, 0.28, 2.61, bark)
    b.box(side * 11.9, 5.43, -343.04, 14.8, 0.12, 0.14, cream)
    for (let j = 0; j < 15; j++) b.box(side * (4.9 + j), 4.99, -343.04, 0.13, 0.91, 0.14, honey)
    b.box(side * 3.69, 11, -346, 11.44, 0.67, 12, slate, 0, -0.84 * side)
    b.box(side * 3.69, 11, -339.91, 11.49, 0.47, 0.28, honey, 0, -0.84 * side)
    b.box(side * 6.64, 3.9, -340.92, 0.55, 7.8, 0.55, bark)
    b.box(side * 6.64, 0.83, -340.92, 1.11, 1.66, 1.12, slate)
    site.block(side * 6.64, -340.92, 1.13, 1.1, 7.46)
  }
  for (let i = 0; i < 8; i++) b.box(0, 7.87 + i * 0.91, -346.62, 13.8 - i * 1.77, 0.96, 8.33, bark)
  b.box(0, 3.77, -344.6, 11.44, 7.54, 4.29, "#3e6173")
  for (let i = -2; i <= 2; i++) b.box(i * 2.54, 3.9, -342.34, 0.23, 7.8, 0.38, honey)
  b.box(0, 2.01, -342.08, 4.06, 4.02, 0.38, slate)
  signs.board(b, 0, 5.93, -341.84, 0, 11, 1.88, "Pine Harbor Lodge", "#155248", cream)
  b.shape("glow", 0, 10.11, -342.28, 2.11, 2.11, 0.31, "#ffd89a", 0, Math.PI / 4)
  site.block(0, -353, 38.16, 15.41, 9.7)
  site.block(0, -344.84, 12.18, 5.82, 10.01)
  for (const side of [-1, 1]) {
    for (const z of [-337, -331]) {
      b.place(side * 9.73, 0, z, -side * Math.PI / 2)
      bench(b)
      b.place(0, 0, 0, 0)
      site.block(side * 9.73, z, 0.72, 2.1, 1)
    }
  }
}

export function resort(site: Site) {
  const { b } = site
  const rand = randomSequence(782)
  lodge(site)
  for (let x = -195; x < 190; x += 34) {
    const height = 13 + rand() * 9.6
    const z = -439 - rand() * 3
    b.shape("cone", x, height / 2, z, 51, height, 36, "#719095", x)
    b.shape("cone", x, height * 0.83, z, 18.21, height * 0.36, 12.95, snow, x)
    site.block(x, z, 36, 27, height * 0.76)
  }
  for (const z of [-341, -295]) {
    for (let x = -187; x < 191; x += 34) {
      if (onRoad(x, z, 8) || Math.abs(x) < 31) continue
      chalet(site, x, z, z < -320 ? 1 : -1, roofs[Math.floor(rand() * 4)])
    }
  }
  for (let x = -127; x < 96; x += 32) chalet(site, x, -392, -1, roofs[Math.floor(rand() * 4)])
  for (const side of [-1, 1]) {
    for (let z = -232; z > -312; z -= 12) {
      pine(site, side * 10.13, z, 8.06 + rand() * 4.01, 1)
      site.streetlight(side * 7.92, z + 2.72, -side)
    }
    for (const z of [-338, -332]) pine(site, side * 16, z, 10.55, 0)
  }
  for (let x = -208; x < 199; x += 10) {
    for (let z = -408; z < -230; z += 12) {
      const px = x + rand() * 6, pz = z + rand() * 6
      if (rand() < 0.48 || onRoad(px, pz, 4.7) || (Math.abs(px) < 33 && pz < -278 && pz > -364)) continue
      if (site.obstacles.some(o => Math.abs(px - o.x) < o.w / 2 + 5 && Math.abs(pz - o.z) < o.d / 2 + 5)) continue
      pine(site, px, pz, 6.35 + rand() * 7.1, Math.floor(rand() * 4))
    }
  }
}

export function turbines(site: Site) {
  const rotors = []
  const { b, signs } = site
  for (const x of [-340.1, -331.9]) {
    b.box(x, 1.6, -335, 0.25, 3.2, 0.25, bark)
    site.block(x, -335, 0.26, 0.26, 3.2)
  }
  signs.board(b, -336, 3.28, -334.75, 0, 10, 2.02, "Wind Point   →", "#155248", cream)
  for (const [x, z] of [[-360, -342], [-313, -342], [-355, -301]]) {
    site.b.shape("taper", x, 6.36, z, 1.41, 12.72, 1.42, cream)
    site.b.box(x, 12.77, z, 1.58, 1.29, 3.42, cream)
    site.b.shape("glow", x, 13.57, z - 1.32, 0.36, 0.31, 0.36, "#ff6d4e")
    site.block(x, z, 1.6, 1.6, 13.3)
    const rotor = new Group()
    rotor.position.set(x, 12.7, z + 2)
    const b = new Batch()
    b.shape("post", 0, 0, 0, 1.55, 0.93, 1.55, teal, 0, 0, Math.PI / 2)
    for (let i = 0; i < 3; i++) {
      const a = 2 * Math.PI * i / 3
      const dx = Math.sin(a), dy = Math.cos(a)
      b.box(dx * 4.1, dy * 4.1, 0, 0.77, 7.33, 0.31, cream, 0, -a)
      b.box(dx * 7.52, dy * 7.52, 0, 0.79, 0.58, 0.34, coral, 0, -a)
    }
    b.finish(site.shapes, rotor)
    site.root.add(rotor)
    rotors.push(rotor)
  }
  for (let i = 0; i < 8; i++) pine(site, -369 + i * 6, -349, 6 + i * 0.4, 1)
  return rotors
}
