import { Group, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace, TextureLoader } from "three"
import type { Furniture } from "../types"

const frames = {
  desk: { w: 1.36, h: 0.75, y: 1.44, z: -0.26 },
  screen: { w: 2.8, h: 1.49, y: 1.73, z: 0.123 },
  poster: { w: 1.46, h: 1.95, y: 1.35, z: 0.08 },
  rug: { w: 4, h: 2.96, y: 0.012, z: 0 },
}

export function frameFor(kind: Furniture["kind"]) {
  return kind in frames ? frames[kind as keyof typeof frames] : undefined
}

export function mountArtwork(object: Group, item: Furniture) {
  const frame = frameFor(item.kind)
  if (!item.image || !frame) return
  const texture = new TextureLoader().load(item.image)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 4
  const art = new Mesh(new PlaneGeometry(frame.w, frame.h), new MeshBasicMaterial({ map: texture }))
  art.position.set(0, frame.y, frame.z)
  if (item.kind === "rug") art.rotation.x = -Math.PI / 2
  object.add(art)
  return () => {
    texture.dispose()
    art.geometry.dispose()
    art.material.dispose()
    art.removeFromParent()
  }
}
