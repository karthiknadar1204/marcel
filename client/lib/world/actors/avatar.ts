import { Float32BufferAttribute, Mesh, MeshLambertMaterial, RingGeometry, SRGBColorSpace, TextureLoader } from 'three'
import type { Profile } from '../types'
import { Model, Part, shade } from './model'

const canvas = '#fff7df'
const navy = '#253047'
const seam = '#162135'
const sunshine = '#ffc95c'
const sides = [-1, 1]

function headwear(head: Part, { style, hair, color }: Profile) {
  const highlight = shade(hair, 1.28)
  const dark = shade(hair, 0.71)
  head.rounded(dark, [0, 0.037, -0.115], [0.516, 0.242, 0.26])
  for (const side of sides) head.rounded(hair, [side * 0.234, 0.054, -0.009], [0.07, 0.162, 0.293])

  if (style === 'cap') {
    head.oval(canvas, [0, 0.137, -0.012], [0.626, 0.392, 0.596])
    head.tube(canvas, [0, 0.154, -0.012], [0.649, 0.086, 0.631])
    head.oval(color, [0, 0.101, 0.252], [0.604, 0.057, 0.396], [0.11, 0, 0])
    head.tube(shade(canvas, 0.866), [0, 0.103, -0.012], [0.658, 0.038, 0.635])
    head.oval(color, [0, 0.335, -0.012], [0.075, 0.044, 0.075])
    head.rounded(dark, [0, 0.133, -0.325], [0.16, 0.089, 0.018])
    head.rounded(color, [0, 0.098, -0.335], [0.212, 0.044, 0.013])
    head.box(sunshine, [-0.058, 0.098, -0.341], [0.049, 0.038, 0.012])
    head.tube(color, [0, 0.195, 0.301], [0.103, 0.01, 0.103], [Math.PI / 2 - 0.28, 0, 0])
    return
  }

  if (style === 'beanie') {
    head.oval(color, [0, 0.148, -0.018], [0.66, 0.488, 0.626])
    head.tube(shade(color, 0.74), [0, 0.143, -0.018], [0.663, 0.126, 0.637])
    head.tube(shade(color, 1.12), [0, 0.178, -0.018], [0.672, 0.027, 0.646])
    head.rounded(canvas, [0, 0.141, 0.3], [0.118, 0.079, 0.017])
    head.oval(canvas, [0, 0.388, -0.018], [0.152, 0.152, 0.152])
    return
  }

  if (style === 'curls') {
    for (let i = 0; i < 11; i++) {
      const phase = i * Math.PI * 2 / 11
      head.oval(i % 3 === 0 ? highlight : hair,
        [0.234 * Math.sin(phase), 0.158 + Math.cos(phase) * 0.057, 0.209 * Math.cos(phase)],
        [0.238, 0.238 + (i % 3) * 0.026, 0.242])
    }
    head.oval(highlight, [0, 0.255, -0.024], [0.48, 0.184, 0.48])
    return
  }

  if (style === 'bun') {
    head.oval(hair, [0, 0.136, -0.026], [0.62, 0.375, 0.591])
    head.tube(color, [0, 0.273, -0.163], [0.238, 0.077, 0.235], [-0.48, 0, 0])
    head.oval(highlight, [0, 0.371, -0.21], [0.306, 0.267, 0.291])
    for (const side of sides) head.oval(hair, [side * 0.23, 0.034, 0.164], [0.077, 0.261, 0.066], [0, 0, side * 0.23])
    return
  }

  head.rounded(hair, [0, 0.189, -0.004], [0.561, 0.192, 0.503])
  if (style === 'bob') {
    head.rounded(hair, [0, -0.018, -0.194], [0.56, 0.417, 0.179])
    for (const side of sides) head.rounded(highlight, [side * 0.248, -0.01, 0.014], [0.116, 0.439, 0.343], [0, 0, side * 0.04])
  }

  head.rounded(highlight, [0.048, 0.151, 0.185], [0.347, 0.141, 0.178], [0, 0.05, -0.196])
  head.rounded(hair, [-0.164, 0.141, 0.169], [0.185, 0.145, 0.146], [0, -0.19, 0.345])
}

function face(head: Part, { skin, hair }: Profile) {
  const blush = shade(skin, 0.855)
  const eyes = head.joint(0, -0.021, 0.211)
  const brows = head.joint(0, 0.048, 0.22)
  const smile = head.joint(0, -0.128, 0.221)
  head.rounded(skin, [0, 0, 0], [0.5, 0.426, 0.435])
  head.oval(blush, [0, -0.07, 0.218], [0.048, 0.033, 0.031])
  for (const side of sides) {
    head.oval(skin, [0.245 * side, -0.059, 0], [0.119, 0.131, 0.097])
    head.oval(blush, [0.161 * side, -0.073, 0.216], [0.061, 0.024, 0.014])
    brows.rounded(hair, [0.108 * side, 0, 0], [0.076, 0.021, 0.019], [0, 0, -side * 0.079])
    eyes.oval('#231e27', [0.11 * side, 0, 0.009], [0.048, 0.071, 0.031])
    eyes.oval('#fffdf1', [0.11 * side + 0.006, 0.013, 0.022], [0.014, 0.018, 0.009])
    smile.box('#643139', [0.036 * side, 0.004, 0], [0.029, 0.013, 0.014], [0, 0, side * 0.42])
  }
  smile.rounded('#643139', [0, -0.002, 0], [0.059, 0.014, 0.014])
  return { eyes, brows, smile }
}

function portrait(head: Part, photo: string) {
  const map = new TextureLoader().load(photo, () => { image.visible = true })
  map.colorSpace = SRGBColorSpace
  const geometry = new RingGeometry(0, 1, 28, 8)
  const vertices = geometry.getAttribute('position')
  const colors = []
  for (let i = 0; i < vertices.count; i++) {
    const radius = Math.hypot(vertices.getX(i), vertices.getY(i))
    vertices.setZ(i, 0.034 * (1 - radius * radius))
    colors.push(1, 1, 1, Math.min(1, Math.max(0, (1 - radius) * 4)))
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 4))
  geometry.scale(0.216, 0.175, 1)
  geometry.computeVertexNormals()
  const material = new MeshLambertMaterial({ map, vertexColors: true, transparent: true, depthWrite: false })
  const image = new Mesh(geometry, material)
  image.visible = false
  image.position.set(0, -0.034, 0.22)
  head.add(image)
  return () => {
    map.dispose()
    material.dispose()
    geometry.dispose()
  }
}

function jacket(chest: Part, color: string) {
  const cuff = shade(color, 0.65)
  chest.hull(color, [
    [0.017, 0.395, 0.257, 0], [0.083, 0.472, 0.33, 0],
    [0.39, 0.49, 0.33, 0], [0.475, 0.397, 0.302, 0],
  ])
  chest.rounded(cuff, [0, 0.045, 0], [0.432, 0.087, 0.306])
  chest.box(cuff, [0, 0.242, 0.166], [0.02, 0.393, 0.011])
  chest.rounded(canvas, [0.107, 0.323, 0.166], [0.093, 0.061, 0.015])
  chest.box(color, [0.107, 0.321, 0.176], [0.038, 0.029, 0.006])
  for (const side of sides) {
    chest.box(cuff, [0.127 * side, 0.146, 0.164], [0.025, 0.118, 0.018], [0, 0, side * 0.78])
    chest.tube(canvas, [0.061 * side, 0.397, 0.165], [0.013, 0.15, 0.013], [0, 0, -0.09 * side])
  }

  chest.rounded(cuff, [0, 0.449, -0.13], [0.391, 0.173, 0.17], [0.33, 0, 0])
  chest.oval(shade(color, 1.12), [0, 0.478, -0.115], [0.431, 0.17, 0.226])

  const patch = chest.joint(0, 0.229, -0.169)
  patch.tube(canvas, [0, 0, 0], [0.228, 0.012, 0.228], [Math.PI / 2, 0, 0])
  patch.tube(navy, [0, 0, -0.006], [0.202, 0.012, 0.202], [Math.PI / 2, 0, 0])
  patch.tube(sunshine, [-0.012, 0.027, -0.013], [0.1, 0.009, 0.1], [Math.PI / 2, 0, 0])
  patch.box(navy, [0, -0.015, -0.02], [0.15, 0.034, 0.01])
  for (const edge of sides) {
    patch.box(canvas, [edge * 0.04, -0.014, -0.027], [0.092, 0.019, 0.008], [0, 0, edge * 0.19])
    patch.box('#78d3c5', [edge * 0.03, -0.048, -0.027], [0.065, 0.015, 0.008], [0, 0, edge * 0.22])
    chest.box(cuff, [0.14 * edge, 0.245, -0.165], [0.012, 0.301, 0.007], [0, 0, edge * -0.11])
  }
}

function limb(hips: Part, chest: Part, side: number, { skin, color }: Profile) {
  const shoulder = chest.joint(side * 0.271, 0.391, 0)
  const elbow = shoulder.joint(0, -0.227, 0)
  elbow.name = 'Elbow'
  shoulder.rounded(color, [0, -0.075, 0], [0.2, 0.327, 0.23])
  shoulder.rounded(canvas, [0, -0.123, 0], [0.205, 0.051, 0.235])
  elbow.rounded(color, [0, -0.087, 0], [0.183, 0.243, 0.211])
  elbow.rounded(shade(color, 0.65), [0, -0.211, 0], [0.161, 0.069, 0.172])
  elbow.rounded(skin, [0, -0.28, 0], [0.138, 0.141, 0.157])
  elbow.oval(skin, [-0.045 * side, -0.262, 0.068], [0.079, 0.069, 0.071])

  const thigh = hips.joint(side * 0.111, 0, 0)
  const knee = thigh.joint(0, -0.33, 0)
  const ankle = knee.joint(0, -0.33, 0)
  thigh.rounded(navy, [0, -0.151, 0], [0.209, 0.403, 0.244])
  thigh.rounded(seam, [side * 0.101, -0.181, 0.009], [0.039, 0.159, 0.155])
  knee.rounded(navy, [0, -0.117, 0], [0.188, 0.301, 0.208])
  knee.tube(canvas, [0, -0.289, 0], [0.152, 0.133, 0.156])
  knee.tube(color, [0, -0.273, 0], [0.153, 0.024, 0.157])

  ankle.rounded(seam, [0, -0.09, 0.052], [0.218, 0.041, 0.356])
  ankle.rounded(canvas, [0, -0.068, 0.052], [0.221, 0.046, 0.361])
  ankle.rounded(canvas, [0, -0.017, 0.052], [0.212, 0.115, 0.329])
  ankle.rounded(color, [0, -0.005, -0.064], [0.216, 0.114, 0.105])
  ankle.box(color, [0.106 * side, -0.018, 0.032], [0.011, 0.04, 0.125], [0.24, 0, 0])
  return { shoulder, elbow, thigh, knee, ankle, side }
}

export function avatar(profile: Profile) {
  const model = new Model()
  const hips = model.body
  const chest = hips.joint(0, 0, 0)
  const head = chest.joint(0, 0.747, 0.022)
  hips.rounded(navy, [0, 0.006, 0], [0.428, 0.198, 0.266])
  chest.tube(profile.skin, [0, 0.495, 0], [0.196, 0.15, 0.195])
  jacket(chest, profile.color)
  const expression = face(head, profile)
  headwear(head, profile)
  const legs = sides.map(side => limb(hips, chest, side, profile))
  const { mesh, dispose } = model.build(2.35)
  const removePhoto = profile.photo ? portrait(head, profile.photo) : null
  return {
    mesh, hips, chest, head, legs, ...expression,
    dispose() {
      removePhoto?.()
      dispose()
    },
  }
}

export type Avatar = ReturnType<typeof avatar>
