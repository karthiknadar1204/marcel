import * as T from "three";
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
  const items = souvenirs.map((s) => {
    const body = new T.Mesh(geometry, gold);
    body.add(new T.Mesh(loop, white));
    body.position.set(s.x, 1.3, s.z);
    group.add(body);
    return body;
  });
  const gate = new T.Mesh(new T.TorusGeometry(3, 0.19, 8, 44), new T.MeshBasicMaterial({ color: 0x1cf7dc }));
  gate.visible = false;
  group.add(gate);
  return {
    update(time: number, collected: number[], race: TimeTrial | null) {
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        item.visible = !collected.includes(i);
        item.rotation.y = time * 1.45 + i;
        item.position.y = 1.42 + Math.sin(2 * time + i) * 0.14;
      }
      gate.visible = !!race;
      if (race) {
        const circuit = race.course,
          checkpoint = race.index;
        gate.scale.setScalar(race.flight ? 4 : race.boat ? 2 : 1);
        const pt = circuit[checkpoint],
          prev = circuit[(checkpoint + circuit.length - 1) % circuit.length];
        gate.position.set(pt.x, race.flight ? 32 : 1.45, pt.z);
        gate.rotation.y = Math.atan2(pt.x - prev.x, pt.z - prev.z);
      }
    },
    dispose() {
      group.removeFromParent();
      geometry.dispose();
      gold.dispose();
      white.dispose();
      loop.dispose();
      gate.geometry.dispose();
      gate.material.dispose();
    },
  };
}
