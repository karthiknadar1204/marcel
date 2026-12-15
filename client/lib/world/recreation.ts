import * as T from "three";
import { Batch, Shapes } from "./city/shapes";
import { ramps, rampHeight, swell } from "./stunts";

function park(root: T.Group, shapes: Shapes) {
  const b = new Batch();
  const colors = ["#048dab", "#f65542", "#6361ca"];
  const chalk = "#fff6de";
  const slate = "#253749";
  for (const [lane, r] of ramps.entries()) {
    const color = colors[lane];
    for (const dir of [-1, 1]) {
      const line = r.z + dir * (r.run + 4);
      for (let i = 0; i < 8; i++) {
        b.box(r.x + ((i - 3.5) * r.width) / 8, 0.042, line, r.width / 8, 0.04, 0.44, i % 2 === 0 ? chalk : slate);
      }
      for (let j = 0; j < 3; j++)
        for (const side of [-1, 1]) {
          const z = line - dir * (1.2 + j);
          b.beam([r.x, 0.065, z - dir * 0.35], [r.x + side * 1.75, 0.065, z + dir * 0.35], 0.41, 0.045, color);
        }
      for (let i = 0; i < 12; i++) {
        const z1 = r.z + (dir * r.run * i) / 12;
        const z2 = r.z + (dir * r.run * (i + 1)) / 12;
        const h1 = rampHeight(r.x, z1);
        const h2 = rampHeight(r.x, z2);
        const middle = (h1 + h2) / 2;
        const z = (z1 + z2) / 2;
        const angle = Math.atan((h1 - h2) / (z2 - z1));
        const length = Math.hypot(h1 - h2, z2 - z1) + 0.015;
        b.box(r.x, middle / 2, z, r.width, middle, Math.abs(z2 - z1), color);
        b.box(r.x, middle + 0.01, z, r.width, 0.08, length, slate, 0, 0, angle);
        for (const side of [-1, 1]) {
          b.box(
            r.x + side * (r.width / 2 - 0.48),
            middle + 0.06,
            z,
            0.82,
            0.06,
            length,
            i % 3 === 0 ? chalk : color,
            0,
            0,
            angle,
          );
        }
        if (i < 2) b.box(r.x, middle + 0.07, z, r.width - 2, 0.045, length, color, 0, 0, angle);
      }
    }
    for (const side of [-1, 1]) {
      const x = r.x + side * (r.width / 2 + 0.5);
      b.column(x, 2.7, r.z, 0.1, 5.4, slate);
      b.box(x, 4.49, r.z, 0.8, 1.98, 0.09, color);
      b.box(x, 5.16, r.z, 0.83, 0.14, 0.12, chalk);
      b.shape("glow", x, 5.6, r.z, 0.21, 0.36, 0.21, "#ffe484");
      for (let i = 0; i < 5; i++) b.box(x, 0.04, 45 + i * 7.9, 0.12, 0.05, 6.5, chalk);
    }
  }
  for (let i = 0; i < 8; i++) {
    const z = 81.5 - 6 * i;
    for (const x of [118, 158]) {
      b.column(x, 0.04, z, 0.56, 0.08, slate);
      b.shape("cone", x, 0.48, z, 0.56, 0.92, 0.56, "#fa5720");
      b.column(x, 0.47, z, 0.33, 0.14, chalk);
    }
  }
  for (let i = 0; i < 11; i++) {
    for (const z of [74, 101]) {
      const x = i * 12 - 60;
      b.column(x, 0.18, z, 0.36, 0.98, "#ee603c");
      b.column(x, 0.38, z, 0.39, 0.18, chalk);
    }
  }
  b.finish(shapes, root);
}

function breakers(root: T.Group) {
  const mesh = new T.PlaneGeometry(136, 30, 152, 30);
  mesh.rotateX(-Math.PI / 2);
  mesh.translate(0, 0, 87.5);
  const pos = mesh.getAttribute("position") as T.BufferAttribute;
  pos.setUsage(T.DynamicDrawUsage);
  const colors = new T.BufferAttribute(new Float32Array(pos.count * 3), 3).setUsage(T.DynamicDrawUsage);
  mesh.setAttribute("color", colors);
  const surface = new T.Mesh(mesh, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }));
  root.add(surface);
  const deep = new T.Color("#209fb7"),
    green = new T.Color("#5fd8c4"),
    foam = new T.Color("#e9fffd");
  const color = new T.Color();
  return {
    update(t: number) {
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i),
          z = pos.getZ(i);
        const h = swell(x, z, t);
        const foamAmount = T.MathUtils.smoothstep(h + 0.096 * Math.sin(i * 5 + t * 4), 0.92, 1.24);
        color
          .copy(deep)
          .lerp(green, Math.min(1, h * 0.95 + 0.07 * Math.cos(i * 14)))
          .lerp(foam, foamAmount);
        colors.setXYZ(i, color.r, color.g, color.b);
        pos.setY(i, h - 0.07 - 0.28 * Math.max(0, 1 - h * 10));
      }
      pos.needsUpdate = colors.needsUpdate = true;
    },
    dispose() {
      mesh.dispose();
      surface.material.dispose();
    },
  };
}

export function recreation(scene: T.Scene) {
  const root = new T.Group();
  scene.add(root);
  const shapes = new Shapes();
  park(root, shapes);
  const waves = breakers(root);
  return {
    update(t: number, x: number, z: number) {
      if (x < 160 && z > -30) waves.update(t);
    },
    dispose() {
      shapes.dispose();
      waves.dispose();
      root.removeFromParent();
    },
  };
}
