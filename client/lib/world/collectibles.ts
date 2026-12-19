import * as T from "three";
import { courseMarkers } from "./course-markers";
import { type TimeTrial, souvenirs } from "./activities";

export function markers(scene: T.Scene) {
  const group = new T.Group();
  scene.add(group);
  const star = new T.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (Math.PI * i) / 5,
      r = i % 2 ? 0.21 : 0.44;
    if (i === 0) star.moveTo(0, r);
    else star.lineTo(Math.sin(a) * r, Math.cos(a) * r);
  }
  star.closePath();
  const geometry = new T.ExtrudeGeometry(star, {
    depth: 0.09,
    bevelSize: 0.02,
    bevelThickness: 0.03,
    bevelSegments: 1,
  });
  const gold = new T.MeshStandardMaterial({ color: 0xffb520, emissive: 0xa74800, roughness: 0.48 });
  const white = new T.MeshBasicMaterial({ color: 0xfff9d2 });
  const loop = new T.TorusGeometry(0.54, 0.023, 6, 30);
  const stars = new T.InstancedMesh(geometry, gold, souvenirs.length);
  const halos = new T.InstancedMesh(loop, white, souvenirs.length);
  for (const mesh of [stars, halos]) {
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.frustumCulled = false;
    group.add(mesh);
  }
  const matrix = new T.Matrix4();
  const gates = courseMarkers(group);
  return {
    update(time: number, collected: number[], race: TimeTrial | null) {
      let n = 0;
      for (let i = 0; i < souvenirs.length; i++) {
        if (collected.includes(i)) continue;
        const { x, z } = souvenirs[i];
        matrix.makeRotationY(time * 1.45 + i);
        matrix.setPosition(x, 1.42 + Math.sin(2 * time + i) * 0.14, z);
        stars.setMatrixAt(n, matrix);
        halos.setMatrixAt(n++, matrix);
      }
      stars.count = halos.count = n;
      stars.instanceMatrix.needsUpdate = true;
      halos.instanceMatrix.needsUpdate = true;
      gates.update(race);
    },
    dispose() {
      group.removeFromParent();
      stars.dispose();
      halos.dispose();
      geometry.dispose();
      gold.dispose();
      white.dispose();
      loop.dispose();
      gates.dispose();
    },
  };
}
