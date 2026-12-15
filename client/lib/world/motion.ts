import { buildings, spawn } from "./layout";
import { poseSchema, type Obstacle, type Point, type Pose } from "./types";

export type Input = { forward: number; right: number; boost: boolean; jump: boolean; brake: boolean };
export const idle: Input = { forward: 0, right: 0, boost: false, jump: false, brake: false };
export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
export const isVehicle = (mode: Pose["mode"]) => mode === "boat" || mode === "car" || mode === "glide";

const radius = { walk: 0.34, skate: 0.45, car: 1.5, boat: 1.5, glide: 0 };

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
  private rise = 0;
  private direction: number;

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
    const edge = Math.max(Math.abs(x), Math.abs(z));
    if (mode === "glide") return edge <= 103;
    if (mode === "boat") return edge >= 72 && edge <= 103;
    const r = radius[mode];
    return edge < 70 - r && !blocked(x, z, r, buildings) && !blocked(x, z, r, this.obstacles);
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
    return mode === "boat" ? { x: 0, z: 76 } : { x: spawn.x, z: spawn.z };
  }

  private fly(input: Input, dt: number, orbiting: boolean, first: boolean) {
    const p = this.pose;
    const altitude = 28 + Math.max(p.speed, 0) * 0.38;
    p.y += (altitude - p.y) * ease(p.y < 24 ? 2.1 : 1.15, dt);
    if (Math.abs(p.y - altitude) < 0.002) p.y = altitude;
    const throttle = input.brake || p.y < 17 ? 0 : Math.max(0, input.forward) * (input.boost ? 28 : 16);
    p.speed += (throttle - p.speed) * ease(input.brake || input.forward < 0 ? 5.5 : 2.8, dt);
    if (Math.abs(p.speed - throttle) < 0.01) p.speed = throttle;
    p.yaw = wrap(p.yaw - input.right * 1.72 * dt);
    p.x = clamp(p.x + Math.sin(p.yaw) * p.speed * dt, -103, 103);
    p.z = clamp(p.z + Math.cos(p.yaw) * p.speed * dt, -103, 103);
    if (!orbiting) this.heading = wrap(this.heading + wrap(p.yaw - this.heading) * ease(first ? 22 : 6, dt));
  }

  teleport(target: Pose) {
    const { x, z } = this.nearest(target, target.mode);
    this.pose = poseSchema.parse({
      ...target,
      x,
      z,
      speed: 0,
      y: target.mode === "glide" ? Math.max(0, target.y) : target.mode === "boat" ? -0.18 : 0,
    });
    this.heading = this.room ? Math.PI : target.yaw;
    this.direction = target.yaw;
    this.rise = 0;
  }

  change(mode: Pose["mode"]) {
    if (this.room || mode === this.pose.mode) return;
    const next = { ...this.pose, mode, emote: "", yaw: this.heading } satisfies Pose;
    if (mode === "boat") Object.assign(next, { x: 0, z: 76, yaw: Math.PI / 2 });
    if (this.pose.mode === "glide" && mode !== "boat") {
      next.x = clamp(next.x, -65, 65);
      next.z = clamp(next.z, -65, 65);
    }
    if (this.pose.mode === "boat" && mode !== "glide") Object.assign(next, { x: 0, z: 65, yaw: Math.PI });
    this.teleport(next);
  }

  act(emote: Pose["emote"]) {
    this.change("walk");
    this.pose.emote = this.pose.emote === emote ? "" : emote;
    this.pose.speed = 0;
  }

  step(input: Input, dt: number, orbiting: boolean, firstPerson: boolean) {
    const p = this.pose;
    const { forward, right, boost, jump } = input;
    if (p.mode === "glide") return this.fly(input, dt, orbiting, firstPerson);
    if (isVehicle(p.mode)) {
      const boat = p.mode === "boat";
      const top = boat ? 17 : 25;
      const throttle = input.brake ? 0 : forward * (forward < 0 ? top * 0.28 : top * (boost ? 1 : 0.72));
      const force = input.brake ? 28 : forward * p.speed < 0 ? 20 : forward ? 11 : 6;
      p.speed += clamp(throttle - p.speed, -force * dt, force * dt);
      const steer = clamp(Math.abs(p.speed) / 3, 0, 1) * Math.sign(p.speed);
      p.yaw = wrap(p.yaw - right * steer * (2.35 - Math.abs(p.speed) * 0.046) * dt);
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
      if (jump && p.y <= 0) this.rise = 6.4;
      this.rise -= 17 * dt;
      p.y = Math.max(0, p.y + this.rise * dt);
      if (!p.y) this.rise = 0;
    }
    const dx = Math.sin(this.direction) * p.speed * dt;
    const dz = Math.cos(this.direction) * p.speed * dt;
    const movedX = this.free(p.x + dx, p.z, p.mode);
    if (movedX) p.x += dx;
    const movedZ = this.free(p.x, p.z + dz, p.mode);
    if (movedZ) p.z += dz;
    if ((!movedX && Math.abs(dx) > Math.abs(dz)) || (!movedZ && Math.abs(dz) >= Math.abs(dx))) p.speed *= 0.35;
  }
}
