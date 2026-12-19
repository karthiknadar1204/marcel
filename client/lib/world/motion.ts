import { buildings, distance, spawn } from "./layout";
import { poseSchema, type Obstacle, type Point, type Pose } from "./types";

import { clamp, ease, wrap, type Input } from "./dynamics";
import { regionalHeight } from "./region";
import { Flight } from "./flight";
import { walkingRoute } from "./walk-route";
import {
  atSea,
  helicopterStart,
  isAircraft,
  landingSite,
  skyline,
  onLand,
  openWater,
  runwayStart,
  surfStart,
} from "./geography";
import { rampHeight, Stunts, swell } from "./stunts";
export { clamp, ease, wrap, idle, type Input } from "./dynamics";
export const isVehicle = (mode: Pose["mode"]) => mode !== "walk" && mode !== "skate";

const radius = { walk: 0.34, skate: 0.45, car: 1.5, boat: 1.5, glide: 0, plane: 0, helicopter: 0, surf: 0.6 };

function blocked(x: number, z: number, r: number, boxes: Obstacle[]) {
  for (const box of boxes) {
    if (Math.abs(x - box.x) < r + box.w / 2 && Math.abs(z - box.z) < r + box.d / 2) return true;
  }
  return false;
}

export class Motion {
  pose: Pose;
  heading: number;
  followCamera = true;
  room: Obstacle[] | null = null;
  readonly stunts = new Stunts();
  private flight = new Flight();
  time = 0;
  private direction: number;
  private steering = 0;
  private route: Point[] = [];
  private legDistance = Infinity;
  private lastProgress = 0;
  private retries = 0;
  private checkpoint?: Pose;
  private previousCheckpoint?: Pose;
  traffic?: (x: number, z: number, r: number) => boolean;

  constructor(
    initial: Pose,
    readonly obstacles: Obstacle[],
  ) {
    this.pose = { ...initial };
    this.heading = this.direction = initial.yaw;
    this.teleport(initial);
  }

  private free(x: number, z: number, mode: Pose["mode"]) {
    if (this.room) return Math.abs(x) <= 5.55 && z >= -4.18 && z <= 4.6 && !blocked(x, z, 0.32, this.room);
    if (mode === "glide" || isAircraft(mode)) return Math.max(Math.abs(x), Math.abs(z)) <= 516;
    if (mode === "surf" || mode === "boat") return openWater(x, z);
    const r = radius[mode];
    if ((mode === "walk" || mode === "skate") && this.traffic?.(x, z, r)) return false;
    if (Math.max(Math.abs(x), Math.abs(z)) > 516) return false;
    if ((mode !== "car" || regionalHeight(x, z) > 0.45) && !onLand(x, z, r)) return false;
    return !blocked(x, z, r, buildings) && !blocked(x, z, r, this.obstacles);
  }

  get destination() {
    return this.route.at(-1) ?? null;
  }

  cancelWalk() {
    this.route = [];
    this.legDistance = Infinity;
    this.retries = 0;
  }

  walkTo(point: Point) {
    this.cancelWalk();
    if (this.room || this.pose.mode !== "walk") return false;
    const goal = { x: point.x, z: point.z };
    const r = radius.walk + 0.14;
    const nearby = [...buildings, ...this.obstacles].filter((box) =>
      Math.abs(box.x - this.pose.x) < 110 + box.w / 2 && Math.abs(box.z - this.pose.z) < 110 + box.d / 2,
    );
    this.route = walkingRoute(this.pose, goal, (x, z) =>
      onLand(x, z, r) && !blocked(x, z, r, nearby) && !this.traffic?.(x, z, r),
    );
    this.lastProgress = this.time;
    return !!this.route.length;
  }

  private followRoute(input: Input): Input {
    if (input.forward || input.right || input.brake || input.jump) {
      this.cancelWalk();
      return input;
    }
    const p = this.pose;
    const target = this.route[0];
    const gap = distance(p, target);
    if (gap <= 0.12) {
      this.route.shift();
      this.legDistance = Infinity;
      return input;
    }
    if (gap < this.legDistance - 0.025) {
      this.legDistance = gap;
      this.lastProgress = this.time;
    } else if (this.time - this.lastProgress > 0.35) {
      const retries = this.retries;
      if (retries < 2 && this.destination && this.walkTo(this.destination)) this.retries = retries + 1;
      else this.cancelWalk();
      return input;
    }
    const delta = this.heading - Math.atan2(target.x - p.x, target.z - p.z);
    const speed = Math.min(1, gap / (input.boost ? 1.15 : 0.62));
    return { ...input, forward: Math.cos(delta) * speed, right: Math.sin(delta) * speed };
  }

  private nearest(point: Point, mode: Pose["mode"]): Point {
    if (this.free(point.x, point.z, mode)) return point;
    for (let r = 0.5; r <= 10; r += 0.5) {
      for (let i = 0; i < 16; i++) {
        const x = point.x + r * Math.sin((i * Math.PI) / 8);
        const z = point.z + r * Math.cos((i * Math.PI) / 8);
        if (this.free(x, z, mode)) return { x, z };
      }
    }
    if (this.room) return { x: 0, z: 3.5 };
    return mode === "surf" ? surfStart : mode === "boat" ? { x: 0, z: 76 } : { x: spawn.x, z: spawn.z };
  }

  private fly(input: Input, dt: number) {
    const p = this.pose;
    const altitude = Math.max(28 + Math.max(p.speed, 0) * 0.38, 28 + 30 * skyline(p));
    p.y += (altitude - p.y) * ease(p.y < 24 ? 2.1 : 1.15, dt);
    if (Math.abs(p.y - altitude) < 0.002) p.y = altitude;
    const throttle =
      input.brake || p.y < 17 + 30 * skyline(p) ? 0 : Math.max(0, input.forward) * (input.boost ? 28 : 16);
    p.speed += (throttle - p.speed) * ease(input.brake || input.forward < 0 ? 5.5 : 2.8, dt);
    if (Math.abs(p.speed - throttle) < 0.01) p.speed = throttle;
    this.steering += (input.right - this.steering) * ease(8, dt);
    p.yaw = wrap(p.yaw - this.steering * 1.72 * dt);
    p.x = clamp(p.x + Math.sin(p.yaw) * p.speed * dt, -516, 516);
    p.z = clamp(p.z + Math.cos(p.yaw) * p.speed * dt, -516, 516);
  }

  teleport(target: Pose) {
    this.cancelWalk();
    const { x, z } = this.nearest(target, target.mode);
    this.pose = poseSchema.parse({
      ...target,
      x,
      z,
      speed: 0,
      pitch: undefined,
      roll: undefined,
      y:
        target.mode === "glide"
          ? clamp(target.y, 0, 64)
          : isAircraft(target.mode)
            ? Math.max(0, target.y)
            : target.mode === "boat"
              ? -0.18
              : target.mode === "surf"
                ? swell(x, z, this.time)
                : rampHeight(x, z) + regionalHeight(x, z),
    });
    if (target.mode === "car" && atSea(this.pose)) this.pose.y = swell(x, z, this.time) - 0.46;
    this.checkpoint = this.previousCheckpoint = undefined;
    this.heading = this.room ? Math.PI : target.yaw;
    this.direction = target.yaw;
    this.steering = 0;
    if (target.mode !== "car") delete this.pose.carColor;
    delete this.pose.pitch;
    delete this.pose.roll;
    this.stunts.reset();
    this.flight.reset(this.pose);
  }

  change(mode: Pose["mode"]) {
    if (this.room || mode === this.pose.mode) return;
    const next = { ...this.pose, mode, emote: "", yaw: this.heading } satisfies Pose;
    const prev = this.pose.mode;
    if (mode === "plane") Object.assign(next, runwayStart);
    else if (mode === "helicopter") Object.assign(next, helicopterStart);
    else if (mode === "surf") Object.assign(next, surfStart);
    else if (mode === "boat") Object.assign(next, { x: 0, z: 76, yaw: Math.PI / 2 });
    else if (mode !== "glide") {
      if (prev === "boat") Object.assign(next, { x: 0, z: 65, yaw: Math.PI });
      else if (prev === "surf") Object.assign(next, { x: 40, z: 61, yaw: Math.PI });
      else if (prev === "glide" || isAircraft(prev) || (prev === "car" && atSea(this.pose)))
        Object.assign(next, landingSite(this.pose));
    }
    next.district = this.pose.district;
    this.teleport(next);
  }

  private saveCheckpoint() {
    const p = this.pose;
    if (this.checkpoint && distance(this.checkpoint, p) < 4) return;
    if (this.stunts.flying || p.y !== 0 || !onLand(p.x, p.z, 2)) return;
    this.previousCheckpoint = this.checkpoint;
    this.checkpoint = { ...p };
  }

  recover() {
    const p = this.pose;
    if (p.mode !== "car" || this.room) return;
    const offshore = atSea(p);
    for (const backup of [this.previousCheckpoint, this.checkpoint]) {
      if (!backup || offshore) continue;
      const gap = distance(backup, p);
      if (gap > 1.5 && gap <= 10 && !this.traffic?.(backup.x, backup.z, radius.car)) return this.teleport(backup);
    }
    const origin = this.nearest(landingSite(p), "walk");
    const heading = offshore ? Math.atan2(origin.x - p.x, origin.z - p.z) : p.yaw + Math.PI;
    for (let r = 1; r <= 12; r++) {
      for (let i = 0; i < 16; i++) {
        const yaw = heading + (i * Math.PI) / 8;
        const x = origin.x + r * Math.sin(yaw);
        const z = origin.z + r * Math.cos(yaw);
        if (onLand(x, z, 2) && this.free(x, z, "car") && !this.traffic?.(x, z, radius.car)) {
          return this.teleport({ ...p, x, z, yaw: wrap(yaw) });
        }
      }
    }
    this.teleport({ ...spawn, mode: "car", district: p.district, carColor: p.carColor });
  }

  dismount() {
    const car = this.pose;
    if (atSea(car)) return this.change("walk");
    const side = [-1, 1]
      .map((sign) => ({
        x: car.x + sign * Math.cos(car.yaw) * 1.9,
        z: car.z - sign * Math.sin(car.yaw) * 1.9,
      }))
      .find((p) => this.free(p.x, p.z, "walk"));
    this.teleport({ ...car, ...side, mode: "walk", yaw: this.heading });
  }

  act(emote: Pose["emote"]) {
    this.cancelWalk();
    this.change("walk");
    this.pose.emote = this.pose.emote === emote ? "" : emote;
    this.pose.speed = 0;
  }

  private walk(input: Input, dt: number) {
    const p = this.pose;
    const skate = p.mode === "skate";
    const amount = Math.min(1, Math.hypot(input.forward, input.right));
    if (amount || input.jump) p.emote = "";
    const target = amount ? this.heading + Math.atan2(-input.right, input.forward) : this.direction;
    const speed = this.room ? 3.1 : skate ? (input.boost ? 13 : 8.8) : input.boost ? 8 : 4.3;
    const braking = skate && input.brake;
    const desired = braking ? 0 : amount * speed;
    const control = this.stunts.flying ? (skate ? 0.85 : 5) : skate ? (braking ? 17 : amount ? 7 : 2) : 20;
    const blend = ease(control, dt);
    const retained = p.speed * (1 - blend);
    const x = Math.sin(this.direction) * retained + Math.sin(target) * desired * blend;
    const z = Math.cos(this.direction) * retained + Math.cos(target) * desired * blend;
    p.speed = Math.hypot(x, z);
    if (p.speed < 0.01) p.speed = 0;
    else this.direction = Math.atan2(x, z);
    if (amount && !braking) {
      const facing = skate && this.stunts.flying ? this.direction : target;
      const turn = wrap(facing - p.yaw) * ease(skate ? 10 : 21, dt);
      p.yaw = wrap(p.yaw + clamp(turn, -15 * dt, 15 * dt));
    }
  }

  private drive(input: Input, dt: number) {
    const p = this.pose;
    const { forward, right, boost, brake } = input;
    const boat = p.mode === "boat" || (p.mode === "car" && atSea(p));
    const surf = p.mode === "surf";
    const highway = p.x < -98 || p.x > 236 || Math.abs(p.z) > 98;
    const top = surf ? 13 + 3 * swell(p.x, p.z, this.time) : boat ? 22 : highway ? 35 : 25;
    const throttle = brake ? 0 : forward * (forward < 0 ? Math.min(9, top * 0.28) : top * (boost ? 1 : 0.72));
    const force = brake ? 28 : forward * p.speed < 0 ? 20 : forward ? 11 : 6;
    const grip = this.stunts.flying ? 0.15 : 1;
    p.speed += clamp(throttle - p.speed, -force * dt * grip, force * dt * grip);
    this.steering += (right - this.steering) * ease(boat ? 6 : surf ? 10 : 15, dt);
    const steering = surf ? 1 : clamp(p.speed / 3, -1, 1);
    const turn = this.steering * steering * (2.35 - Math.abs(p.speed) * 0.041);
    p.yaw = wrap(p.yaw - turn * grip * dt);
    this.direction = p.yaw;
  }

  private advance(dt: number) {
    const p = this.pose;
    if (!p.speed) return;
    const dx = Math.sin(this.direction) * p.speed * dt;
    const dz = Math.cos(this.direction) * p.speed * dt;
    const blockedX = Math.abs(dx) > 1e-8 && !this.free(p.x + dx, p.z, p.mode);
    if (!blockedX) p.x += dx;
    const blockedZ = Math.abs(dz) > 1e-8 && !this.free(p.x, p.z + dz, p.mode);
    if (!blockedZ) p.z += dz;
    if (!blockedX && !blockedZ) return;
    if (isVehicle(p.mode)) {
      if (Math.abs(dx) > Math.abs(dz) ? blockedX : blockedZ) p.speed *= 0.35;
      return;
    }
    const x = blockedX ? 0 : dx;
    const z = blockedZ ? 0 : dz;
    p.speed = Math.hypot(x, z) / dt;
    if (p.speed < 0.01) p.speed = 0;
    else this.direction = Math.atan2(x, z);
  }

  step(input: Input, dt: number, orbiting: boolean, firstPerson: boolean) {
    this.time += dt;
    const p = this.pose;
    const aircraft = isAircraft(p.mode);
    if (p.mode === "glide") this.fly(input, dt);
    else if (aircraft) this.flight.step(p, input, dt);
    else if (isVehicle(p.mode)) this.drive(input, dt);
    else this.walk(this.route.length ? this.followRoute(input) : input, dt);
    if (!orbiting && (firstPerson || this.followCamera) && (isVehicle(p.mode) || this.route.length)) {
      const turn = wrap(p.yaw - this.heading);
      const rate = firstPerson ? 24 : this.route.length ? 4 : 6;
      const limit = (firstPerson ? 8 : 3.6) * dt;
      this.heading = wrap(this.heading + clamp(turn * ease(rate, dt), -limit, limit));
    }
    if (aircraft || p.mode === "glide") return;
    if (p.mode === "car") this.saveCheckpoint();
    this.advance(dt);
    if (p.mode === "boat") {
      p.y = -0.18 + swell(p.x, p.z, this.time);
      return;
    }
    const afloat = p.mode === "car" && atSea(p);
    let ground = p.mode === "surf" || afloat
      ? swell(p.x, p.z, this.time) - (afloat ? 0.46 : 0)
      : rampHeight(p.x, p.z) + regionalHeight(p.x, p.z);
    if (p.mode === "car" && !this.stunts.flying && Math.min(ground, p.y) < 0)
      ground = clamp(ground, p.y - 3 * dt, p.y + 3 * dt);
    this.stunts.step(p, ground, input, dt);
  }
}
