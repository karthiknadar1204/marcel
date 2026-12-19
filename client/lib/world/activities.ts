import { regions, inside, destinations, bridges } from "./region";
import { airport, helipad, runway, stuntPark, airportLand, openWater, onLand } from "./geography";
import { buildings, distance, landmarks, neighbourhoodAt, neighbourhoods, spawn } from "./layout";
import type { Obstacle, Point, Pose } from "./types";

export const souvenirs = [
  { x: -8, z: 8, name: "Fountain" },
  { x: 31, z: -12, name: "Promenade" },
  { x: 0, z: -45, name: "North Gate" },
  { x: 22, z: -52, name: "Fairground" },
  { x: -54, z: -48, name: "Beacon" },
  { x: -49, z: 30, name: "West End" },
  { x: 38, z: 56, name: "Sunset" },
  { x: 0, z: 63, name: "Fishing Pier" },
  { x: -30, z: 80, name: "Lagoon" },
  ...destinations.map(({ x, z, yaw, name }) => ({
    x: x + Math.round(Math.sin(yaw) * 14),
    z: z + Math.round(Math.cos(yaw) * 14),
    name,
  })),
];

export function starStart(star: Point, obstacles: Obstacle[]): Pose {
  const boat = openWater(star.x, star.z);
  const boxes = [...buildings, ...obstacles];
  function clear({ x, z }: Point) {
    if (boat) return openWater(x, z);
    if (!onLand(x, z, 0.5)) return false;
    return !boxes.some(
      (box) => Math.abs(x - box.x) < 0.5 + box.w / 2 && Math.abs(z - box.z) < 0.5 + box.d / 2,
    );
  }
  for (const length of [10, 7, 4]) {
    for (let i = 0; i < 12; i++) {
      const yaw = (i * Math.PI) / 6;
      const at = (d: number) => ({ x: star.x - Math.sin(yaw) * d, z: star.z - Math.cos(yaw) * d });
      let safe = true;
      for (let d = length; d >= 1 && safe; d -= 0.5) safe = clear(at(d));
      if (safe) return { ...spawn, ...at(length), yaw, mode: boat ? "boat" : "walk" };
    }
  }
  return { ...spawn, x: star.x, z: star.z + 5 };
}

export const circuit = [
  { x: 55, z: -12 },
  { x: 55, z: -30 },
  { x: 35, z: -31 },
  { x: 0, z: -31 },
  { x: -34, z: -31 },
  { x: -55, z: -30 },
  { x: -55, z: 0 },
  { x: -55, z: 30 },
  { x: -34, z: 31 },
  { x: 0, z: 31 },
  { x: 35, z: 31 },
  { x: 55, z: 30 },
  { x: 55, z: 14 },
];

export const skyCircuit = [
  { x: 193, z: -26 },
  { x: 160, z: -67 },
  { x: 81, z: -62 },
  { x: 6, z: -43 },
  { x: -37, z: -5 },
  { x: 0, z: 54 },
  { x: 92, z: 67 },
  { x: 168, z: 59 },
  { x: 193, z: 18 },
];
export const boatCircuit = [
  { x: 48, z: 105 },
  { x: 98, z: 119 },
  { x: 120, z: 157 },
  { x: 83, z: 188 },
  { x: 20, z: 189 },
  { x: -31, z: 161 },
  { x: -78, z: 182 },
  { x: -119, z: 143 },
  { x: -86, z: 106 },
  { x: -36, z: 95 },
  { x: 0, z: 105 },
];

export const boatStartingLine: Pose = { ...spawn, x: 0, z: 105, y: -0.18, yaw: Math.PI / 2, mode: "boat" };
export const startingLine: Pose = { ...spawn, x: 55, z: 14, mode: "car" };
export const places: (Point & { name: string; yaw?: number })[] = [
  { name: "Marcel Airport", ...airport, yaw: Math.PI },
  { name: "Stunt park", ...stuntPark, yaw: Math.PI },
  { name: "Surf beach", x: 40, z: 61, yaw: 0 },
  { name: "Runway", ...runway, yaw: Math.PI },
  { name: "Helipad", ...helipad, yaw: -Math.PI / 2 },
  ...neighbourhoods,
  ...destinations.filter((d) => d.name !== neighbourhoods[0].name),
  { name: "Fountain Square", x: 0, z: 9 },
  { name: "North Arcade", x: -10, z: -48.5 },
  { name: "Marcel Café", x: 10, z: -48.5 },
  { name: "Ferris wheel", x: 45, z: -52, yaw: -2.11 },
  { name: "Lighthouse", x: -60, z: -57 },
  { name: "West Gardens", x: -55, z: 5 },
  { name: "East Park", x: 55, z: 4 },
  { name: "Vinyl Club", x: -10, z: 48.5 },
  { name: "Atelier", x: 10, z: 48.5 },
  { name: "Sunset Beach", x: 40, z: 57 },
  { name: "Fishing Pier", x: 0, z: 65 },
];

export function locationName({ x, z }: Point) {
  if (Math.abs(z) < 11 && Math.abs(x) < 19) return "Fountain Square";
  const area = neighbourhoodAt(x, z);
  if (area) return area.name;
  const region = regions.find((r) => inside(r, x, z, 0));
  if (region) return region.name;
  if (bridges.some((b) => inside(b, x, z, 0))) return "Coast Highway";
  if (airportLand(x, z, 0))
    return x > 175 ? "Runway" : x < 160 && z > 39 ? "Stunt park" : z < -30 ? "Helipad" : "Marcel Airport";
  if (x >= 70 && x < 114 && Math.abs(z - 31) < 5) return "Airport bridge";
  if (Math.abs(x) < 68 && z > 73) return "Surf beach";
  if (Math.max(Math.abs(x), Math.abs(z)) >= 70) return "Open water";
  const place = landmarks.find((l) => Math.abs(x - l.x) < 5.5 && Math.abs(z - l.z) < 10);
  if (place) return place.name;
  if (z > 51) return x > 18 ? "Sunset Beach" : "Fishing Pier";
  if (z < -50) return x < -40 ? "Lighthouse" : x > 17 ? "Fairground" : "North Arcade";
  if (Math.abs(x) > 51) return x < 0 ? "West Gardens" : "East Park";

  return z < 0 ? "North Studios" : "South Studios";
}

export class TimeTrial {
  readonly course;
  readonly flight;
  readonly boat;
  constructor(mode: boolean | "boat" = false) {
    this.flight = mode === true;
    this.boat = mode === "boat";
    this.course = this.flight ? skyCircuit : this.boat ? boatCircuit : circuit;
  }
  index = 0;
  elapsed = 0;
  finished = false;

  tick(pose: Pose, dt: number) {
    if (this.finished) return;
    this.elapsed += dt;
    const flat = distance(pose, this.course[this.index]);
    const gap = this.flight ? Math.hypot(flat, pose.y - 32) : flat;
    if (gap > (this.flight ? 12 : this.boat ? 7 : 5)) return;
    this.index++;
    this.finished = this.index === this.course.length;
  }
}

export function displayTime(seconds: number) {
  const ticks = Math.round(seconds * 100);
  return Math.floor(ticks / 6000) + ":" + ((ticks % 6000) / 100).toFixed(2).padStart(5, "0");
}
