import * as T from "three";
import type { TimeTrial } from "./activities";
import type { Point } from "./types";
import { runwayStart } from "./geography";
import { distance } from "./layout";

function arrowhead() {
  const path = new T.Shape();
  path.moveTo(0, 0.9);
  path.lineTo(-1.4, -0.3);
  path.lineTo(-1.4, -0.95);
  path.lineTo(0, 0.15);
  path.lineTo(1.4, -0.95);
  path.lineTo(1.4, -0.3);
  path.closePath();
  return new T.ShapeGeometry(path).rotateX(Math.PI / 2);
}

export function courseMarkers(parent: T.Group) {
  const ring = new T.TorusGeometry(3, 0.2, 8, 44);
  const current = new T.Mesh(ring, new T.MeshBasicMaterial({ color: 0x1cf7dc }));
  const next = new T.Mesh(
    ring,
    new T.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
    }),
  );
  const arrows = new T.InstancedMesh(
    arrowhead(),
    new T.MeshBasicMaterial({
      color: 0xe3fff8,
      side: T.DoubleSide,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    }),
    14,
  );
  const group = new T.Group();
  group.add(current, next, arrows);
  group.visible = false;
  parent.add(group);

  const matrix = new T.Matrix4();
  const scale = new T.Vector3(0.66, 0.66, 0.66);
  const yaw = (from: Point, to: Point) => Math.atan2(to.x - from.x, to.z - from.z);

  function path(a: Point, b: Point, boat: boolean, preview: boolean) {
    const length = distance(a, b);
    const spacing = boat ? 9 : 5.5;
    const offset = preview ? spacing : spacing / 2;
    const end = preview ? Math.min(length, 3 * spacing) : length - offset;
    for (let d = offset; d < end && arrows.count < arrows.instanceMatrix.count; d += spacing) {
      const ratio = d / length;
      const x = a.x + ratio * (b.x - a.x);
      const z = a.z + ratio * (b.z - a.z);
      matrix.makeRotationY(yaw(a, b));
      if (preview) matrix.scale(scale);
      matrix.setPosition(x, boat ? 0.25 : 0.12, z);
      arrows.setMatrixAt(arrows.count++, matrix);
    }
  }

  let gate: Point | undefined;
  return {
    update(race: TimeTrial | null) {
      const point = race?.course[race.index];
      group.visible = !!point;
      if (!point || !race || point === gate) return;
      gate = point;
      const before =
        race.course[race.index - 1] ?? (race.flight ? runwayStart : race.course[race.course.length - 1]);
      const after = race.course[race.index + 1];
      const height = race.flight ? 32 : 1.45;
      current.material.color.setHex(after ? 0x1cf7dc : 0xffc844);
      current.scale.setScalar(race.flight ? 4 : race.boat ? 2 : 1);
      current.position.set(point.x, height, point.z);
      current.rotation.y = yaw(before, point);
      next.visible = !!after;
      if (after) {
        next.scale.copy(current.scale);
        next.position.set(after.x, height, after.z);
        next.rotation.y = yaw(point, after);
      }
      arrows.visible = !race.flight;
      if (race.flight) return;
      arrows.count = 0;
      path(before, point, race.boat, false);
      if (after) path(point, after, race.boat, true);
      arrows.instanceMatrix.needsUpdate = true;
      arrows.computeBoundingSphere();
    },
    dispose() {
      group.removeFromParent();
      ring.dispose();
      current.material.dispose();
      next.material.dispose();
      arrows.material.dispose();
      arrows.geometry.dispose();
      arrows.dispose();
    },
  };
}
