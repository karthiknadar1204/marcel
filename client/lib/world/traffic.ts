import type { Scene } from "three";
import { createActor } from "./actors";
import { carDetails, fleet } from "./actors/garage";
import { clamp, wrap } from "./dynamics";
import { onLand } from "./geography";
import { buildings, distance, spawn } from "./layout";
import { regionalHeight } from "./region";
import { rampHeight } from "./stunts";
import { initialParking, locate, parked, trafficRoutes, type TrafficCar } from "./traffic-routes";
import type { Obstacle, Point, Pose } from "./types";

type Actor = ReturnType<typeof createActor>;
type Driver = { actor: Actor; pose: Pose; age: number; exitYaw: number };
const reach = 3.55;
const vacant = { name: "", color: "#ffffff", hair: "#271d19", skin: "#e5a977", style: "cap", photo: "" };

function blockDistance(pose: Pose, point: Point, width: number, gap: number) {
  const dx = point.x - pose.x,
    dz = point.z - pose.z;
  const x = Math.sin(pose.yaw),
    z = Math.cos(pose.yaw);
  const ahead = dx * x + dz * z;
  if (ahead <= 0 || Math.abs(dx * z - dz * x) > width) return Infinity;
  return Math.max(0, ahead - gap);
}

function overlaps(a: Pose, b: Pose) {
  const dx = a.x - b.x,
    dz = a.z - b.z;
  if (dx * dx + dz * dz > 19) return false;
  const same = Math.abs(Math.cos(a.yaw - b.yaw)),
    across = Math.abs(Math.sin(a.yaw - b.yaw));
  for (const yaw of [a.yaw, b.yaw]) {
    const x = Math.sin(yaw),
      z = Math.cos(yaw);
    if (Math.abs(dx * z - dz * x) > 0.95 * (1 + same) + 1.86 * across) return false;
    if (Math.abs(dx * x + dz * z) > 1.86 * (1 + same) + 0.95 * across) return false;
  }
  return true;
}

function advance(car: TrafficCar, dt: number, player: Pose, neighbors: TrafficCar[]) {
  const { pose, lane } = car;
  if (!lane) return;
  if (lane.cooldown > 0) {
    lane.cooldown = Math.max(0, lane.cooldown - dt);
    return;
  }

  let remaining = Infinity;
  const range = distance(pose, player);
  if (range < 85) {
    const walking = player.mode === "walk" || player.mode === "skate";
    if (Math.abs(player.y - pose.y) < 1.8) {
      remaining = blockDistance(pose, player, walking ? 2.18 : 2.4, walking ? 2.85 : 4.84);
      if (walking && range < reach && remaining === Infinity) remaining = 0;
    }
    for (const other of neighbors) {
      if (car === other || distance(pose, other.pose) > 22) continue;
      const sideways = Math.abs(Math.sin(other.pose.yaw - pose.yaw));
      remaining = Math.min(remaining, blockDistance(pose, other.pose, 1.94 + sideways, 4.43));
    }
  }

  const goal = Math.min(lane.cruise, Math.sqrt(14 * remaining));
  pose.speed += clamp(goal - pose.speed, -10 * dt, 4.3 * dt);
  const step = Math.min(remaining, pose.speed * dt);
  if (!step) pose.speed = 0;
  lane.phase = (lane.phase + 1 + (lane.direction * step) / lane.length) % 1;
  locate(pose, lane);
}

export function createTraffic(scene: Scene, obstacles: Obstacle[]) {
  const routes = trafficRoutes();
  const parkedByDistrict = new Map<number, TrafficCar[]>();
  const visible = new Map<TrafficCar, Actor>();
  const drivers = new Set<Driver>();
  const fixed = [...buildings, ...obstacles];
  let district = -1;
  let parking: TrafficCar[] = [];

  function clear(x: number, z: number, radius: number) {
    if (!onLand(x, z, radius)) return false;
    return !fixed.some(
      (box) => Math.abs(x - box.x) < box.w / 2 + radius && Math.abs(z - box.z) < box.d / 2 + radius,
    );
  }

  function place(car: TrafficCar, player: Pose | null) {
    const pose = car.pose;
    const { x, z, yaw } = pose;
    for (const [side, ahead] of [
      [0, 0],
      [2.36, 0],
      [-2.36, 0],
      [0, 4.16],
      [0, -4.16],
      [4.7, 0],
      [-4.7, 0],
    ]) {
      pose.x = x + side * Math.cos(yaw) + ahead * Math.sin(yaw);
      pose.z = z - side * Math.sin(yaw) + ahead * Math.cos(yaw);
      if (player && distance(player, pose) < 2.25) continue;
      if (!clear(pose.x, pose.z, 1.5)) continue;
      if (parking.some((other) => overlaps(other.pose, pose))) continue;
      if (routes.some((other) => other.lane?.cooldown === 0 && overlaps(other.pose, pose))) continue;
      pose.y = regionalHeight(pose.x, pose.z) + rampHeight(pose.x, pose.z);
      parking.push(car);
      return;
    }
  }

  function unload() {
    for (const actor of visible.values()) actor.dispose();
    visible.clear();
    for (const driver of drivers) driver.actor.dispose();
    drivers.clear();
  }

  function enter(player: Pose) {
    if (district === player.district) return;
    unload();
    district = player.district;
    const saved = parkedByDistrict.get(district);
    parking = saved ?? [];
    if (saved) return;
    parkedByDistrict.set(district, parking);
    for (const car of initialParking(district)) {
      if (player.mode === "car" && overlaps(player, car.pose)) continue;
      place(car, player);
    }
  }

  function show(car: TrafficCar, elapsed: number, dt: number, player: Pose) {
    const { pose, lane } = car;
    const range = distance(pose, player);
    let actor = visible.get(car);
    if (range > 84 || (lane && lane.cooldown > 0)) {
      actor?.dispose();
      visible.delete(car);
      return;
    }
    if (!actor) {
      if (range > 74) return;
      const playerOverlap = range < (player.mode === "car" ? 4.2 : 2.52) && Math.abs(player.y - pose.y) < 1.8;
      if (
        lane &&
        (playerOverlap ||
          parking.some((other) => overlaps(pose, other.pose)) ||
          [...visible.keys()].some((other) => overlaps(pose, other.pose)))
      ) {
        lane.phase = (lane.phase + 0.5 + 14 / lane.length) % 1;
        locate(pose, lane);
        return;
      }
      actor = createActor(lane?.driver ?? vacant, !!lane);
      actor.root.name = lane ? "Port Marcel traffic" : "Parked car";
      scene.add(actor.root);
      visible.set(car, actor);
    }
    actor.update(pose, elapsed, dt);
  }

  function stepDriver(driver: Driver, elapsed: number, dt: number, player: Pose) {
    const { actor, pose } = driver;
    driver.age += dt;
    if (distance(pose, player) > 42 || driver.age > 48) {
      actor.dispose();
      drivers.delete(driver);
      return;
    }
    const leaving = driver.age < 0.52;
    const reacts = !leaving && driver.age < 2.12;
    pose.emote = reacts ? "wave" : "";
    pose.speed = reacts ? 0 : 1.74;
    const yaw = reacts ? Math.atan2(player.x - pose.x, player.z - pose.z) : driver.exitYaw;
    pose.yaw += wrap(yaw - pose.yaw) * (1 - Math.exp(-10 * dt));
    if (!reacts) {
      const x = pose.x + Math.sin(driver.exitYaw) * pose.speed * dt;
      const z = pose.z + Math.cos(driver.exitYaw) * pose.speed * dt;
      if (clear(x, z, 0.35) && !blocked(x, z, 0.35)) {
        pose.x = x;
        pose.z = z;
        pose.y = regionalHeight(x, z);
      } else driver.exitYaw += Math.PI / 2;
    }
    actor.update(pose, elapsed, dt);
  }

  function update(elapsed: number, dt: number, player: Pose) {
    enter(player);
    const neighbors = [...visible.keys()];
    for (const car of routes) {
      advance(car, dt, player, neighbors);
      show(car, elapsed, dt, player);
    }
    for (const car of parking) show(car, elapsed, dt, player);
    for (const driver of drivers) stepDriver(driver, elapsed, dt, player);
  }

  function closest(player: Pose) {
    if (player.mode !== "walk" || player.room || player.district !== district) return null;
    let nearest: TrafficCar | null = null;
    let range = reach;
    for (const car of visible.keys()) {
      if (Math.abs(car.pose.y - player.y) > 1.52) continue;
      const d = distance(car.pose, player);
      if (d < range) {
        range = d;
        nearest = car;
      }
    }
    return nearest;
  }

  function nearby(player: Pose) {
    const target = closest(player);
    return target ? carDetails(target.pose.carColor ?? "").name : null;
  }

  function take(player: Pose): Pose | null {
    const car = closest(player);
    if (!car) return null;
    const actor = visible.get(car);
    if (!actor) return null;
    const pose = { ...car.pose, district, speed: 0 };
    visible.delete(car);
    if (car.lane) {
      let exitYaw = pose.yaw + Math.PI / 2;
      const sideX = pose.x + 1.93 * Math.sin(exitYaw),
        sideZ = pose.z + 1.93 * Math.cos(exitYaw);
      if (!clear(sideX, sideZ, 0.35) || blocked(sideX, sideZ, 0.35)) exitYaw -= Math.PI;
      const pedestrian: Pose = {
        ...spawn,
        district,
        yaw: exitYaw,
        y: pose.y,
        x: pose.x + 1.02 * Math.sin(exitYaw),
        z: pose.z + 1.02 * Math.cos(exitYaw),
      };
      actor.root.name = "Port Marcel driver";
      actor.update(pedestrian, 0, 0);
      drivers.add({ actor, pose: pedestrian, age: 0, exitYaw });
      car.lane.phase = (car.lane.phase + 0.5 + 14 / car.lane.length) % 1;
      car.lane.cooldown = 24;
      locate(car.pose, car.lane);
    } else {
      parking.splice(parking.indexOf(car), 1);
      actor.dispose();
    }
    return pose;
  }

  function blocked(x: number, z: number, radius: number) {
    for (const car of visible.keys()) {
      const pose = car.pose;
      if (pose.speed > 0.25) continue;
      const dx = x - pose.x,
        dz = z - pose.z;
      const sx = Math.sin(pose.yaw),
        sz = Math.cos(pose.yaw);
      if (Math.abs(dx * sz - dz * sx) < 0.91 + radius && Math.abs(dx * sx + dz * sz) < 1.82 + radius)
        return true;
    }
    return false;
  }

  function park(pose: Pose, fallbackColor?: string) {
    if (pose.mode !== "car" || pose.room) return;
    enter(pose);
    const paint = pose.carColor ?? fallbackColor ?? fleet[0].color;
    if (parking.some((other) => distance(pose, other.pose) < 0.1 && other.pose.carColor === paint)) return;
    const car = parked(pose.x, pose.z, pose.yaw, paint, pose.district);
    place(car, null);
    if (parking.includes(car)) show(car, 0, 0, pose);
  }

  function dispose() {
    unload();
    parkedByDistrict.clear();
  }

  return { update, nearby, take, park, blocked, dispose };
}
