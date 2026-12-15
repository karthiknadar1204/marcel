import { spawn } from "./layout";
import type { Point, Pose } from "./types";

export const airport = { x: 136, z: 31 };
export const runway = { x: 193, z: 64 };
export const helipad = { x: 148, z: -49 };
export const stuntPark = { x: 138, z: 83 };
export const surfBeach = { x: -42, z: 89 };
export const runwayStart: Pose = { ...spawn, ...runway, mode: "plane" };
export const helicopterStart: Pose = { ...spawn, ...helipad, mode: "helicopter", yaw: -Math.PI / 2 };
export const surfStart: Pose = { ...spawn, ...surfBeach, mode: "surf", yaw: Math.PI / 2 };
export const stuntStart: Pose = { ...spawn, ...stuntPark, mode: "skate" };

export function airportLand(x: number, z: number, r: number) {
  return x >= 114 + r && x <= 222 - r && Math.abs(z) <= 91 - r;
}

export function onLand(x: number, z: number, r: number) {
  const bridge = x >= 68 && x <= 116 && Math.abs(z - 31) < 4.85 - r;
  return bridge || airportLand(x, z, r) || Math.max(Math.abs(x), Math.abs(z)) < 70 - r;
}

export function openWater(x: number, z: number) {
  return (
    Math.max(Math.abs(x), Math.abs(z)) >= 72 &&
    x >= -103 &&
    x <= 248 &&
    Math.abs(z) <= 103 &&
    !airportLand(x, z, -2) &&
    !(x >= 69 && x <= 115 && Math.abs(z - 31) < 7)
  );
}

export function landingSite(point: Point) {
  if (onLand(point.x, point.z, 2)) return { x: point.x, z: point.z };
  const east = point.x > 92;
  return {
    x: Math.min(east ? 218 : 65, Math.max(east ? 118 : -65, point.x)),
    z: Math.min(east ? 86 : 65, Math.max(east ? -86 : -65, point.z)),
  };
}

export function isAircraft(mode: Pose["mode"]) {
  return mode === "plane" || mode === "helicopter";
}

export function boardingPoint({ x, z }: Point) {
  if (x >= 114 && x < 164 && z > 19 && z < 39) return "airport";
  if (Math.abs(x - helipad.x) < 14 && Math.abs(z - helipad.z) < 10) return "helicopter";
  if (Math.abs(x - runway.x) < 21 && Math.abs(z - runway.z) < 13) return "plane";
  if (x >= 117 && x <= 159 && z >= 40 && z <= 86) return "stunts";
  if (z > 55 && z < 70 && Math.abs(x) < 65) return "surf";
  if (x > 51 && x < 110 && Math.abs(z - 31) < 5) return "airport";
}
