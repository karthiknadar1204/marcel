import type { Obstacle, Point, Pose, Studio } from "./types";

export type Lot = Point & { slot: number; dir: 1 | -1 };

export const lots: Lot[] = [-21, 21, -42, 42].flatMap((z, row) =>
  [-10, 10, -21, 21, -32, 32, -43, 43].map((x, i) => ({
    slot: row * 8 + i,
    x,
    z,
    dir: z < 0 ? 1 : -1,
  })),
);

export const landmarks: (Lot & { name: string })[] = [
  { slot: 32, x: -10, z: -57, dir: 1, name: "Arcade" },
  { slot: 33, x: 10, z: -57, dir: 1, name: "Marcel Café" },
  { slot: 34, x: -10, z: 57, dir: -1, name: "Vinyl Club" },
  { slot: 35, x: 10, z: 57, dir: -1, name: "Atelier" },
];

export const buildings: Obstacle[] = [...lots, ...landmarks].map(({ x, z }) => ({ x, z, w: 10.4, d: 10 }));
export const spawn: Pose = { x: 0, z: 9, y: 0, yaw: Math.PI, speed: 0, mode: "walk", emote: "", district: 0 };

export function distance(a: Point, b: Point) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

export function arrival(slot: number): Pose {
  const { x, z, dir } = lots[slot % lots.length];
  return { ...spawn, x, z: z + dir * 8.5, yaw: dir === 1 ? Math.PI : 0, district: Math.floor(slot / lots.length) };
}

export function inDistrict(studios: Studio[], district: number) {
  return studios
    .filter((s) => Math.floor(s.slot / lots.length) === district)
    .map((s) => ({ ...s, slot: s.slot % lots.length }));
}
