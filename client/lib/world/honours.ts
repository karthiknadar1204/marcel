import { Batch, type Shapes } from "./city/shapes";
import { Group } from "three";
import type { Obstacle } from "./types";

const ink = "#193443";
const deep = "#102632";
const tile = "#226969";
const honey = "#ffc660";
const brass = "#d48d3a";
const stone = "#ffedd0";
const mahogany = "#ae6440";

export const hallX = -26.5;
export const hallZ = -21;
export const boardZ = -34;

export function boundaries(): Obstacle[] {
  return [
    { x: hallX, z: hallZ - 4.78, w: 20.4, d: 0.47 },
    { x: hallX, z: hallZ - 1.6, w: 2.9, d: 2.9 },
    ...[-1, 1].flatMap((s) => [
      { x: hallX + 10 * s, z: hallZ, w: 0.42, d: 10 },
      { x: hallX + 6.1 * s, z: hallZ + 4.34, w: 0.92, d: 0.92 },
      { x: hallX + 9.26 * s, z: hallZ + 4.34, w: 0.92, d: 0.92 },
      { x: 4.52 * s, z: boardZ, w: 0.58, d: 0.58 },
    ]),
  ];
}

export function podium(shapes: Shapes) {
  const root = new Group();
  root.name = "Champion's cup";
  root.position.set(hallX, 1.21, hallZ - 1.6);
  const cup = new Batch();
  cup.shape("taper", 0, 0.17, 0, 1, 0.33, 1, honey);
  cup.column(0, 0.37, 0, 0.67, 0.15, brass);
  cup.column(0, 0.58, 0, 0.26, 0.4, honey);
  cup.shape("rock", 0, 0.72, 0, 0.53, 0.41, 0.53, brass);
  cup.shape("taper", 0, 0.94, 0, 1.14, 0.42, 1.14, honey, 0, Math.PI);
  cup.shape("taper", 0, 1.46, 0, 1.71, 0.8, 1.71, honey, 0, Math.PI);
  cup.column(0, 1.83, 0, 1.76, 0.09, brass);
  cup.column(0, 1.91, 0, 1.86, 0.12, honey);
  cup.column(0, 1.968, 0, 1.61, 0.02, "#a36227");
  for (const s of [-1, 1]) {
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 10,
        u = ((i + 1) * Math.PI) / 10;
      cup.beam(
        [s * (0.64 + 0.64 * Math.sin(a)), 1.29 + 0.49 * Math.cos(a), 0],
        [s * (0.64 + 0.64 * Math.sin(u)), 1.29 + 0.49 * Math.cos(u), 0],
        0.115,
        0.12,
        honey,
      );
    }
    cup.shape("post", 0, 1.45, s * 0.685, 0.61, 0.103, 0.61, brass, 0, 0, Math.PI / 2);
    cup.box(0, 1.47, s * 0.75, 0.116, 0.36, 0.044, stone);
    cup.box(-s * 0.06, 1.57, s * 0.75, 0.17, 0.11, 0.044, stone, 0, s * 0.55);
  }
  cup.finish(shapes, root);
  return root;
}

export function hall(shapes: Shapes) {
  const root = new Group();
  root.name = "Hall of Fame";
  root.position.set(hallX, 0, hallZ);
  const b = new Batch();
  b.box(0, 0.025, 0, 20.5, 0.07, 10, deep);
  b.box(0, 0.058, 0, 19.92, 0.02, 9.61, "#eddcc3");
  b.box(0, 0.077, 2, 4.27, 0.03, 9.24, "#af3943");
  b.box(0, 2.34, -4.78, 20.4, 4.7, 0.47, deep);
  b.box(0, 0.41, -1.6, 2.02, 0.67, 2.02, ink);
  b.column(0, 0.19, -1.6, 3.15, 0.23, tile);
  b.column(0, 0.31, -1.6, 2.89, 0.08, honey);
  b.column(0, 0.6, -1.6, 2.55, 0.56, ink);
  b.column(0, 0.91, -1.6, 2.72, 0.1, honey);
  b.column(0, 1, -1.6, 2.3, 0.1, deep);
  b.shape("glow", 0, 0.67, -0.369, 0.78, 0.25, 0.05, honey);
  for (const s of [-1, 1]) {
    b.box(s * 1.86, 0.097, 2, 0.084, 0.013, 9.24, honey);
    b.box(s * 10, 2.4, 0, 0.42, 4.8, 10, ink);
    b.box(s * 9.75, 0.32, 0, 0.17, 0.53, 10, tile);
    for (let i = -4; i <= 4; i++) {
      b.box(s * 9.74, 2.5, i * 1.07, 0.14, 3.8, 0.076, brass);
      b.box(s * 9.7, 2.43, i * 1.07, 0.05, 3.11, 0.027, honey);
    }
    for (const x of [6.1, 9.26]) {
      b.column(x * s, 2.2, 4.34, 0.69, 4.4, stone);
      for (const y of [0.26, 4.03]) {
        b.column(x * s, y, 4.34, 0.98, 0.38, ink);
        b.column(x * s, y, 4.34, 1.04, 0.11, honey);
      }
      for (const y of [0.51, 3.81]) b.column(x * s, y, 4.34, 0.8, 0.14, brass);
    }
    for (let i = 0; i < 5; i++) {
      b.box(s * (6.45 + i * 0.79), 4.64, 5.25, 0.16, 1.32 - i * 0.17, 0.12, honey);
    }
    for (const x of [0, 3.4, 6.8]) {
      b.column(x * s, 4.49, -1.61, 0.74, 0.21, ink);
      b.shape("glow", x * s, 4.36, -1.61, 0.47, 0.077, 0.47, stone);
    }
  }
  b.box(0, 4.7, -0.1, 20.6, 0.4, 10.46, mahogany);
  b.box(0, 4.65, 4.97, 20.6, 1.3, 0.42, tile);
  b.box(0, 4.005, 4.99, 20.7, 0.15, 0.52, brass);
  b.box(0, 5.33, 0, 20.83, 0.15, 10.67, honey);
  b.box(0, 5.53, -0.07, 19.97, 0.27, 10, ink);
  b.box(0, 5.8, -0.04, 18.4, 0.32, 9.4, tile);
  b.box(0, 5.98, -0.04, 18.55, 0.06, 9.46, brass);
  for (let i = 0; i < 36; i++) b.shape("glow", -9.79 + i * 0.56, 4.13, 5.19, 0.098, 0.073, 0.057, "#fff0ae");
  b.finish(shapes, root);
  return root;
}

export function scoreboard(shapes: Shapes) {
  const root = new Group();
  root.name = "Fountain Square • Weekly top ten";
  root.position.z = boardZ;
  const b = new Batch();
  for (const s of [-1, 1]) {
    const x = s * 4.52;
    b.column(x, 2.08, 0, 0.38, 4.16, ink);
    b.column(x, 0.26, 0, 0.64, 0.52, tile);
    for (const y of [0.53, 3.28, 3.69]) b.column(x, y, 0, 0.44, 0.12, honey);
    b.beam([x, 2.78, 0], [s * 3.34, 4, 0], 0.22, 0.23, ink);
    b.box(s * 4.88, 6.23, 0, 0.26, 4.63, 0.64, ink);
    b.shape("glow", s * 5.03, 6.22, 0, 0.067, 4.32, 0.41, "#ffd478");
    for (let i = 0; i < 3; i++)
      b.box(s * (5.24 + i * 0.23), 7.71 - i * 0.11, 0, 0.22, 0.58 - i * 0.13, 0.33, honey);
  }
  b.box(0, 6.23, 0, 9.75, 4.67, 0.59, deep);
  b.box(0, 8.58, 0, 9.74, 0.12, 0.62, honey);
  b.box(0, 3.91, 0, 9.97, 0.16, 0.75, tile);
  b.shape("glow", 0, 3.81, 0, 9.52, 0.047, 0.14, stone);
  b.finish(shapes, root);
  return root;
}
