import { distance, landmarks, spawn } from "./layout";
import type { Point, Pose } from "./types";

export const souvenirs = [
  { x: -8, z: 8, name: "Fountain" },
  { x: 31, z: -12, name: "Promenade" },
  { x: 0, z: -45, name: "North Gate" },
  { x: 22, z: -52, name: "Fairground" },
  { x: -54, z: -48, name: "Beacon" },
  { x: -49, z: 30, name: "West End" },
  { x: 38, z: 56, name: "Sunset" },
  { x: 0, z: 63, name: "Harbour" },
  { x: -30, z: 80, name: "Lagoon" },
];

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

export const startingLine: Pose = { ...spawn, x: 55, z: 14, mode: "car" };
export const places = [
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
  { name: "Harbour", x: 0, z: 65 },
];

export function locationName({ x, z }: Point) {
  if (Math.max(Math.abs(x), Math.abs(z)) >= 70) return "Open water";
  const place = landmarks.find((l) => Math.abs(x - l.x) < 5.5 && Math.abs(z - l.z) < 10);
  if (place) return place.name;
  if (z > 51) return x > 18 ? "Sunset Beach" : "Harbour";
  if (z < -50) return x < -40 ? "Lighthouse" : x > 17 ? "Fairground" : "North Arcade";
  if (Math.abs(x) > 51) return x < 0 ? "West Gardens" : "East Park";
  if (Math.abs(z) < 13 && Math.abs(x) < 19) return "Fountain Square";
  return z < 0 ? "North Studios" : "South Studios";
}

export class TimeTrial {
  index = 0;
  elapsed = 0;
  finished = false;

  tick(pose: Pose, dt: number) {
    if (this.finished) return;
    this.elapsed += dt;
    if (distance(pose, circuit[this.index]) > 5) return;
    this.index++;
    this.finished = this.index === circuit.length;
  }
}

export function displayTime(seconds: number) {
  return Math.floor(seconds / 60) + ":" + (seconds % 60).toFixed(2).padStart(5, "0");
}
