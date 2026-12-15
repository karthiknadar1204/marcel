import { Group } from "three";
import { Batch, type Shapes } from "./city/shapes";

const signal = "#fa4724";
const cream = "#fff3d3";
const blue = "#133551";
const yellow = "#ffbb30";
const glass = "#72d4e8";

export function towplane(shapes: Shapes) {
  const plane = new Group();
  plane.name = "Marcel Express";
  const body = new Batch();
  const half = Math.PI / 2;
  body.shape("taper", -1.44, 0.08, 0, 1.62, 4.45, 1.67, signal, 0, half);
  body.shape("taper", -3.63, 0.23, 0, 1.05, 1.75, 1.04, cream, 0, half);
  body.shape("post", 1.74, 0.08, 0, 1.77, 2.5, 1.77, signal, 0, half);
  body.shape("post", 2.95, 0.08, 0, 1.94, 1.1, 1.94, yellow, 0, half);
  body.shape("post", 3.55, 0.08, 0, 1.82, 0.22, 1.82, blue, 0, half);
  body.shape("rock", 3.96, 0.08, 0, 0.88, 0.84, 0.84, signal);
  body.shape("rock", -0.14, 0.84, 0, 2.48, 1.63, 1.44, blue);
  body.shape("rock", -0.02, 0.93, 0, 2.15, 1.5, 1.48, glass);
  body.box(-0.06, 1.15, 0, 0.085, 1.03, 1.42, blue);
  body.box(-3.66, 1.02, 0, 1.55, 2.07, 0.2, signal, 0, 0.33);
  body.box(-4, 1.94, 0, 1.56, 0.36, 0.23, yellow);
  body.box(-3.7, 0.32, 0, 1.29, 0.19, 4, signal);
  for (const s of [-1, 1]) {
    body.box(-3.87, 1.34, s * 0.11, 1.09, 0.3, 0.026, cream);
    body.box(-3.7, 0.32, s * 1.92, 1.33, 0.22, 0.39, yellow);
    body.beam([-3.54, 0.33, s * 0.41], [2.42, 0.16, s * 0.87], 0.21, 0.16, cream);
    body.beam([0.4, -0.34, 0], [1.56, -1.57, s * 1.06], 0.17, 0.17, blue);
    body.beam([2.18, -0.28, 0], [1.56, -1.57, s * 1.06], 0.17, 0.17, blue);
    body.shape("post", 1.56, -1.57, s * 1.12, 1.05, 0.42, 1.05, blue, 0, 0, half);
    body.shape("post", 1.56, -1.57, s * 1.36, 0.53, 0.09, 0.53, cream, 0, 0, half);
    for (const y of [-0.42, 2.04]) {
      const x = y > 0 ? 0.92 : 0.66;
      body.box(x, y, s * 2.94, 1.93, 0.17, 5.9, yellow);
      body.box(x + 0.82, y, s * 2.96, 0.31, 0.195, 5.94, signal);
      body.box(x, y, s * 5.12, 1.94, 0.2, 0.28, cream);
      body.box(x, y, s * 5.73, 1.94, 0.22, 0.42, signal);
      body.shape("glow", x + 0.76, y, s * 5.96, 0.27, 0.23, 0.13, s > 0 ? "#ff5444" : "#68ffce");
    }
    for (const z of [1.05, 4.48]) {
      body.beam([0.15, -0.43, s * z], [1.81, 2.05, s * z], 0.13, 0.13, blue);
      body.beam([1.4, -0.43, s * z], [0.36, 2.05, s * z], 0.13, 0.13, blue);
    }
  }
  body.finish(shapes, plane);
  const hub = new Group();
  hub.position.set(3.77, 0.08, 0);
  const prop = new Batch();
  prop.box(0, 0, 0, 0.11, 4.23, 0.28, blue);
  for (const side of [-1, 1]) prop.box(0, side * 2, 0, 0.13, 0.31, 0.29, cream);
  prop.finish(shapes, hub);
  plane.add(hub);
  return { plane, hub };
}
