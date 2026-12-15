import { buildings, spawn } from "./layout";
import { poseSchema, type Obstacle, type Point, type Pose } from "./types";

import { clamp, ease, wrap, type Input } from "./dynamics";
import { regionalHeight } from "./region";
import { Flight } from "./flight";
import {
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
  room: Obstacle[] | null = null;
  readonly stunts = new Stunts();
  private flight = new Flight();
  time = 0;
  private direction: number;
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
    return onLand(x, z, r) && !blocked(x, z, r, buildings) && !blocked(x, z, r, this.obstacles);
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

  private fly(input: Input, dt: number, orbiting: boolean, first: boolean) {
    const p = this.pose;
    const altitude = Math.max(28 + Math.max(p.speed, 0) * 0.38, 28 + 30 * skyline(p));
    p.y += (altitude - p.y) * ease(p.y < 24 ? 2.1 : 1.15, dt);
    if (Math.abs(p.y - altitude) < 0.002) p.y = altitude;
    const throttle =
      input.brake || p.y < 17 + 30 * skyline(p) ? 0 : Math.max(0, input.forward) * (input.boost ? 28 : 16);
    p.speed += (throttle - p.speed) * ease(input.brake || input.forward < 0 ? 5.5 : 2.8, dt);
    if (Math.abs(p.speed - throttle) < 0.01) p.speed = throttle;
    p.yaw = wrap(p.yaw - input.right * 1.72 * dt);
    p.x = clamp(p.x + Math.sin(p.yaw) * p.speed * dt, -516, 516);
    p.z = clamp(p.z + Math.cos(p.yaw) * p.speed * dt, -516, 516);
    if (!orbiting) this.heading = wrap(this.heading + wrap(p.yaw - this.heading) * ease(first ? 22 : 6, dt));
  }

  teleport(target: Pose) {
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
    this.heading = this.room ? Math.PI : target.yaw;
    this.direction = target.yaw;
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
      else if (prev === "glide" || isAircraft(prev)) Object.assign(next, landingSite(this.pose));
    }
    next.district = this.pose.district;
    this.teleport(next);
  }

  dismount() {
    const car = this.pose;
    const side = [-1, 1]
      .map((sign) => ({
        x: car.x + sign * Math.cos(car.yaw) * 1.9,
        z: car.z - sign * Math.sin(car.yaw) * 1.9,
      }))
      .find((p) => this.free(p.x, p.z, "walk"));
    this.teleport({ ...car, ...side, mode: "walk", yaw: this.heading });
  }

  act(emote: Pose["emote"]) {
    this.change("walk");
    this.pose.emote = this.pose.emote === emote ? "" : emote;
    this.pose.speed = 0;
  }

  step(input: Input, dt: number, orbiting: boolean, firstPerson: boolean) {
    this.time += dt;
    const p = this.pose;
    if (isAircraft(p.mode)) {
      this.flight.step(p, input, dt);
      if (!orbiting)
        this.heading = wrap(this.heading + wrap(p.yaw - this.heading) * ease(firstPerson ? 24 : 6, dt));
      return;
    }
    const { forward, right, boost, jump } = input;
    if (p.mode === "glide") return this.fly(input, dt, orbiting, firstPerson);
    if (isVehicle(p.mode)) {
      const boat = p.mode === "boat";
      const surf = p.mode === "surf";
      const highway = p.x < -98 || p.x > 236 || Math.abs(p.z) > 98;
      const top = surf ? 13 + 3 * swell(p.x, p.z, this.time) : boat ? 22 : highway ? 35 : 25;
      const throttle = input.brake
        ? 0
        : forward * (forward < 0 ? Math.min(9, top * 0.28) : top * (boost ? 1 : 0.72));
      const force = input.brake ? 28 : forward * p.speed < 0 ? 20 : forward ? 11 : 6;
      p.speed += clamp(throttle - p.speed, -force * dt, force * dt);
      const steer = surf ? 1 : clamp(Math.abs(p.speed) / 3, 0, 1) * Math.sign(p.speed);
      p.yaw = wrap(p.yaw - right * steer * (2.35 - Math.abs(p.speed) * 0.041) * dt);
      this.direction = p.yaw;
      if (!orbiting)
        this.heading = wrap(this.heading + wrap(p.yaw - this.heading) * ease(firstPerson ? 24 : 6, dt));
    } else {
      const skate = p.mode === "skate";
      const amount = Math.min(1, Math.hypot(forward, right));
      if (amount || jump) p.emote = "";
      if (amount) {
        this.direction = this.heading + Math.atan2(-right, forward);
        p.yaw = wrap(p.yaw + wrap(this.direction - p.yaw) * ease(skate ? 10 : 21, dt));
      }
      const speed = this.room ? 3.1 : skate ? (boost ? 13 : 8.8) : boost ? 8 : 4.3;
      p.speed += (amount * speed - p.speed) * ease(skate ? 7 : 20, dt);
      if (p.speed < 0.01) p.speed = 0;
    }
    const dx = Math.sin(this.direction) * p.speed * dt;
    const dz = Math.cos(this.direction) * p.speed * dt;
    const movedX = this.free(p.x + dx, p.z, p.mode);
    if (movedX) p.x += dx;
    const movedZ = this.free(p.x, p.z + dz, p.mode);
    if (movedZ) p.z += dz;
    if (p.mode === "boat") p.y = -0.18 + swell(p.x, p.z, this.time);
    else {
      const ground =
        p.mode === "surf" ? swell(p.x, p.z, this.time) : rampHeight(p.x, p.z) + regionalHeight(p.x, p.z);
      this.stunts.step(p, ground, input, dt);
    }
    if ((!movedX && Math.abs(dx) > Math.abs(dz)) || (!movedZ && Math.abs(dz) >= Math.abs(dx))) p.speed *= 0.35;
  }
}
