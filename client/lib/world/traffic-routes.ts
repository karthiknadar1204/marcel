import { Path, Vector2 } from "three";
import { fleet } from "./actors/garage";
import { spawn } from "./layout";
import { regionalHeight } from "./region";
import type { Pose, Profile } from "./types";

export function circuit(x: number, z: number, bend: number, cx = 0, cz = 0) {
  const left = cx - x,
    right = cx + x,
    top = cz - z,
    bottom = cz + z;
  const path = new Path();
  path.moveTo(left + bend, top);
  path.lineTo(right - bend, top);
  path.quadraticCurveTo(right, top, right, top + bend);
  path.lineTo(right, bottom - bend);
  path.quadraticCurveTo(right, bottom, right - bend, bottom);
  path.lineTo(left + bend, bottom);
  path.quadraticCurveTo(left, bottom, left, bottom - bend);
  path.lineTo(left, top + bend);
  path.quadraticCurveTo(left, top, left + bend, top);
  return path;
}

type Lane = {
  path: Path;
  phase: number;
  length: number;
  direction: number;
  cruise: number;
  cooldown: number;
  driver: Profile;
};

export type TrafficCar = { pose: Pose; lane: Lane | null };

export function parked(x: number, z: number, yaw: number, paint: string, district: number): TrafficCar {
  return {
    pose: { ...spawn, x, z, y: regionalHeight(x, z), mode: "car", yaw, carColor: paint, district },
    lane: null,
  };
}

export function initialParking(district: number) {
  const points = [
    [2, 13.2, Math.PI, 0],
    [-1.98, -40, 0, 1],
    [50.8, 14, 0, 3],
    [-50.8, -15, Math.PI, 6],
    [134, 26.8, Math.PI / 2, 4],
    [153, -45, Math.PI, 2],
    [144, 80, Math.PI, 5],
    [-340.9, 14, Math.PI, 3],
    [-402, 40.8, Math.PI / 2, 7],
    [5, -315.3, -Math.PI / 2, 1],
    [-155, -410, Math.PI, 8],
    [365.2, 107, 0, 8],
    [317, -74, Math.PI, 2],
    [88, 324.8, Math.PI / 2, 5],
    [-120, 379.2, -Math.PI / 2, 0],
    [-340.8, -308, Math.PI, 6],
    [-331.2, 307, 0, 4],
  ];
  return points.map(([x, z, yaw, index]) => parked(x, z, yaw, fleet[index].color, district));
}

const drivers = [
  ["short", "#cb4f40", "#39313a", "#d99271"],
  ["curls", "#e1a53d", "#342233", "#825446"],
  ["cap", "#367dd3", "#533026", "#f0bb87"],
  ["bob", "#c168a6", "#7a4237", "#e0a478"],
  ["bun", "#49a99b", "#221d29", "#a56948"],
  ["beanie", "#924989", "#f6ca86", "#f1bca1"],
];

const point = new Vector2(),
  ahead = new Vector2();

export function locate(pose: Pose, lane: Lane) {
  lane.path.getPoint(lane.phase, point);
  lane.path.getPoint((lane.phase + 1 + (lane.direction * 0.32) / lane.length) % 1, ahead);
  pose.x = point.x;
  pose.z = point.y;
  pose.yaw = Math.atan2(ahead.x - pose.x, ahead.y - pose.z);
  pose.y = regionalHeight(pose.x, pose.z);
  pose.pitch = -Math.atan2(regionalHeight(ahead.x, ahead.y) - pose.y, 0.32);
}

export function trafficRoutes() {
  const cars: TrafficCar[] = [];
  function loop(path: Path, count: number, speed: number) {
    const length = path.getLength();
    for (let i = 0; i < count; i++) {
      const index = cars.length;
      const [style, color, hair, skin] = drivers[index % drivers.length];
      const driver = { style, color, hair, skin, name: "Driver", photo: "" };
      const lane = {
        path,
        length,
        driver,
        cruise: Math.abs(speed),
        direction: Math.sign(speed),
        phase: (i + 0.38) / count,
        cooldown: 0,
      };
      const pose: Pose = {
        ...spawn,
        mode: "car",
        speed: lane.cruise,
        carColor: fleet[(index * 5 + 1) % fleet.length].color,
      };
      locate(pose, lane);
      cars.push({ pose, lane });
    }
  }

  loop(circuit(53.4, 29.4, 3.5), 5, 8.4);
  loop(circuit(56.6, 32.6, 6.7), 5, -9.2);
  loop(circuit(355.1, 322.1, 8, 17, 0), 30, 16);
  loop(circuit(350.9, 317.9, 6, 17, 0), 30, -14);
  loop(circuit(91.1, 106.1, 7, -333, -8), 12, 10);
  loop(circuit(86.9, 101.9, 5, -333, -8), 9, -11);
  loop(circuit(129.9, 45.4, 6, -26, -367.5), 9, -12);
  loop(circuit(124.1, 59.6, 7, -23, 326.5), 10, 11);
  loop(circuit(26.9, 174.9, 6, 341, 7), 9, -12);
  loop(circuit(154, 2.1, 2.1, -210, -31), 8, 11.5);
  loop(circuit(2.1, 135, 2.1, 0, -185), 6, 11);
  loop(circuit(46, 1.6, 1.6, 106, 31), 3, 8.4);
  loop(circuit(2.1, 115, 2.1, 165, 204), 6, 13.5);
  loop(circuit(2.1, 115, 2.1, 165, -204), 6, 13.5);
  return cars;
}
