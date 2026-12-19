import type { Obstacle, Point, Pose, Studio } from "./types";

export type Lot = Point & { slot: number; dir: 1 | -1 };

export const plotsPerNeighbourhood = 20;
export const neighbourhoods = [
  { id: "saas", name: "Downtown", color: "#286791", x: -336, z: -31, yaw: -Math.PI / 2 },
  { id: "ai", name: "Neon District", color: "#7844bc", x: -336, z: -112, yaw: -Math.PI / 2 },
  { id: "creative", name: "Creative Quarter", color: "#bc4e46", x: 21, z: 0, yaw: Math.PI },
  { id: "games", name: "Arcade District", color: "#cc5323", x: -336, z: 96, yaw: -Math.PI / 2 },
  { id: "opensource", name: "Harbour", color: "#007369", x: -25, z: 384, yaw: -Math.PI / 2 },
] as const;

export type Neighbourhood = (typeof neighbourhoods)[number];

export function neighbourhoodAt(x: number, z: number) {
  return neighbourhoods.find((area) =>
    area.id === "creative"
      ? Math.abs(x) < 49 && Math.abs(z) <= 47
      : Math.abs(x - area.x) <= 78 && Math.abs(z - area.z) <= 23,
  );
}

const creativeRows = [
  { z: -21, xs: [-10, 10, 21, 32, 43, -43] },
  { z: 21, xs: [-10, 10, -21, 21, -32, 32, -43, 43] },
  { z: -42, xs: [-10, 10] },
  { z: 42, xs: [-10, 10, -21, 21] },
];

const avenueOffsets = [-20, 20, -32, 32, -44, 44, -56, 56, -68, 68];
export const lots: Lot[] = neighbourhoods.flatMap((area, i) => {
  const plots =
    area.id === "creative"
      ? creativeRows.flatMap(({ z, xs }) => xs.map((x) => ({ x, z, dir: z < 0 ? (1 as const) : (-1 as const) })))
      : ([1, -1] as const).flatMap((dir) =>
          avenueOffsets.map((dx) => ({ x: area.x + dx, z: area.z - 15 * dir, dir })),
        );
  return plots.map((plot, index) => ({ ...plot, slot: i * plotsPerNeighbourhood + index }));
});

export const landmarks = [
  { slot: lots.length, x: -10, z: -57, dir: 1, name: "Arcade", label: "Play a game", panel: "games" },
  { slot: lots.length + 1, x: 10, z: -57, dir: 1, name: "Marcel Café", label: "Open chat", panel: "chat" },
  { slot: lots.length + 2, x: -10, z: 57, dir: -1, name: "Vinyl Club", label: "City radio", panel: "menu" },
  { slot: lots.length + 3, x: 10, z: 57, dir: -1, name: "Atelier", label: "Style your avatar", panel: "avatar" },
  { slot: lots.length + 4, x: -21, z: -42, dir: 1, name: "Discovery Pavilion", label: "Browse projects", panel: "discover" },
] as const satisfies readonly (Lot & { name: string; label: string; panel: string })[];

export function landmarkAt(pose: Point) {
  return landmarks.find((l) => Math.abs(pose.x - l.x) < 5 && Math.abs(pose.z - l.z - l.dir * 6.6) < 3.3);
}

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
