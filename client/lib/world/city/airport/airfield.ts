import { PlaneGeometry } from "three"
import { boulevard, Ground, pavingLayer } from "../ground"
import { randomSequence } from "../shapes"

const paint = "#fff9e1"
const gold = "#ffc452"
const asphalt = "#536371"
const tau = Math.PI * 2

function runway(ctx: CanvasRenderingContext2D) {
  ctx.save()
  ctx.translate(193, 0)
  ctx.fillStyle = asphalt
  ctx.fillRect(-14, -84, 28, 168)
  ctx.fillStyle = "#40515e"
  ctx.fillRect(-12, -84, 24, 168)
  ctx.fillStyle = paint
  for (const side of [-1, 1]) ctx.fillRect(side * 11.65 - 0.14, -84, 0.28, 168)
  for (let z = -60; z <= 60; z += 8) ctx.fillRect(-0.21, z - 2, 0.42, 4)
  for (const threshold of ["36", "18"]) {
    ctx.fillRect(-11.5, 82.35, 23, 0.41)
    for (const side of [-1, 1]) {
      for (let i = 0; i < 6; i++) ctx.fillRect(side * (1.55 + i * 1.68) - 0.56, 76, 1.12, 5.36)
      ctx.fillRect(side * 7 - 1.06, 50, 2.12, 7)
      for (let i = 0; i < 2; i++) ctx.fillRect(side * (7 + i * 1.61) - 0.48, 40, 0.96, 4)
    }
    ctx.textAlign = "center"
    ctx.font = "900 8px Arial, sans-serif"
    ctx.fillText(threshold, 0, 73, 8.7)
    const skid = ctx.createLinearGradient(0, 37, 0, 71)
    skid.addColorStop(0, "#161d2600")
    skid.addColorStop(0.65, "#161d2650")
    skid.addColorStop(1, "#161d2600")
    ctx.fillStyle = skid
    for (const x of [-3.7, -2.82, 2.73, 3.61]) ctx.fillRect(x, 37, 0.38, 34)
    ctx.fillStyle = paint
    ctx.rotate(Math.PI)
  }
  ctx.restore()
}

function helipad(ctx: CanvasRenderingContext2D) {
  ctx.save()
  ctx.translate(148, -49)
  for (const [radius, color] of [
    [10.9, asphalt], [9.8, gold], [9.49, "#337078"], [7, paint], [6.49, "#337078"],
  ] as const) {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(0, 0, radius, 0, tau)
    ctx.fill()
  }
  ctx.fillStyle = paint
  ctx.fillRect(-3.36, -4.16, 1.38, 8.32)
  ctx.fillRect(1.98, -4.16, 1.38, 8.32)
  ctx.fillRect(-2.3, -0.63, 4.6, 1.26)
  for (let i = 0; i < 16; i++) {
    ctx.rotate(tau / 16)
    ctx.fillRect(-0.18, -9.4, 0.36, i % 4 ? 0.56 : 1.56)
  }
  ctx.restore()
}

function taxiways(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = asphalt
  ctx.fillRect(159, -80, 12, 150)
  for (const z of [-73, -49, -16, 64]) {
    ctx.fillRect(z === 64 ? 159 : 148, z - 6, z === 64 ? 20 : 31, 12)
    ctx.fillStyle = gold
    ctx.fillRect(z === 64 ? 165 : 148, z - 0.12, z === 64 ? 15 : 32, 0.24)
    ctx.fillStyle = paint
    ctx.fillRect(173.45, z - 5, 0.29, 10)
    for (let i = -5; i < 5; i++) ctx.fillRect(174.04, z + i, 0.29, 0.64)
    ctx.fillStyle = asphalt
  }
  ctx.fillStyle = gold
  ctx.fillRect(164.9, -73, 0.2, 137)
  ctx.strokeStyle = gold
  ctx.lineWidth = 0.22
  ctx.beginPath()
  ctx.moveTo(165, 57)
  ctx.arcTo(165, 64, 172, 64, 6)
  ctx.moveTo(165, -42)
  ctx.arcTo(165, -49, 158, -49, 6)
  ctx.stroke()
  for (let z = -70; z < 64; z += 4.5) {
    ctx.fillStyle = paint
    ctx.fillRect(160.09, z, 0.16, 2)
    ctx.fillRect(169.67, z, 0.16, 2)
  }
}

function apron(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = "#c2c4bf"
  ctx.fillRect(116, -85, 44, 171)
  ctx.fillStyle = "#d5d5ca"
  ctx.fillRect(116, 14, 43, 13)
  ctx.fillStyle = "#b0b9bc"
  ctx.fillRect(117, 40, 42, 46)
  ctx.fillStyle = "#48586538"
  for (let x = 117; x < 160; x += 4.2) ctx.fillRect(x, -85, 0.068, 171)
  for (let z = -85; z < 86; z += 4.5) ctx.fillRect(116, z, 44, 0.064)
  ctx.lineWidth = 0.24
  ctx.strokeStyle = paint
  ctx.strokeRect(116.56, 39.58, 42.88, 46.84)
  ctx.strokeStyle = gold
  ctx.strokeRect(116.2, 39.22, 43.6, 47.56)
  ctx.strokeStyle = "#f6e5ce"
  ctx.strokeRect(125, -32, 32, 28)
  ctx.strokeRect(133, -83, 24, 20)
  ctx.fillStyle = gold
  ctx.fillRect(140.85, -32, 0.3, 27)
  for (const z of [-8, -10, -12]) ctx.fillRect(139, z, 4, 0.19)
  ctx.fillStyle = "#e97754"
  for (const z of [-33, -60]) for (let i = 0; i < 26; i++) ctx.fillRect(119 + 1.55 * i, z, 1, 0.19)
}

function accessRoad(ctx: CanvasRenderingContext2D) {
  ctx.save()
  ctx.translate(114, 31)
  ctx.rotate(-Math.PI / 2)
  boulevard(ctx, 0, 46, 8)
  ctx.restore()
  for (const x of [136, 155.6]) {
    ctx.fillStyle = "#657381"
    ctx.fillRect(x - 1.9, 28, 3.8, 6)
    ctx.fillStyle = paint
    for (let i = 0; i < 9; i++) ctx.fillRect(x - 1.75, 28.2 + i * 0.65, 3.5, 0.36)
  }
  ctx.fillStyle = gold
  for (let x = 123; x < 152; x += 1.34) {
    if (Math.abs(x - 136) > 2) ctx.fillRect(x, 26.25, 0.88, 0.34)
  }
  ctx.fillStyle = "#347c83"
  ctx.fillRect(133.8, 15, 4.4, 11.7)
  for (let i = 0; i < 3; i++) {
    ctx.strokeStyle = paint
    ctx.lineWidth = 0.21
    ctx.beginPath()
    ctx.moveTo(135, 24.8 - i * 1.54)
    ctx.lineTo(136, 24.1 - i * 1.54)
    ctx.lineTo(137, 24.8 - i * 1.54)
    ctx.stroke()
  }
}

function surface(ctx: CanvasRenderingContext2D) {
  const random = randomSequence(277)
  ctx.fillStyle = "#92ba77"
  ctx.fillRect(114, -91, 108, 182)
  ctx.fillStyle = "#9ec47b"
  for (let z = -91; z < 91; z += 14) ctx.fillRect(114, z, 108, 7)
  ctx.strokeStyle = "#ddceb5"
  ctx.lineWidth = 2.5
  ctx.strokeRect(115.25, -89.75, 105.5, 179.5)
  apron(ctx)
  runway(ctx)
  taxiways(ctx)
  helipad(ctx)
  accessRoad(ctx)
  for (let i = 0; i < 5500; i++) {
    ctx.fillStyle = i % 2 ? "#151c3314" : "#fff8d51a"
    ctx.fillRect(114 + random() * 108, random() * 182 - 91, 0.11 + random() * 0.28, 0.11)
  }
}

export function airfield() {
  return new Ground("Marcel International", [
    pavingLayer(new PlaneGeometry(108, 182), [1280, 2048], [168, 0], surface),
  ])
}
