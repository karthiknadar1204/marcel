import { clamp, ease, type Input } from "./dynamics";
import type { Pose } from "./types";

export const ramps = [
  { x: 125, z: 61, width: 9, run: 6, height: 1.8 },
  { x: 138, z: 64, width: 10, run: 8, height: 3.25 },
  { x: 151, z: 60, width: 9, run: 6, height: 2.5 },
];

export function rampHeight(x: number, z: number) {
  if (x < 118 || x > 157 || z < 52 || z > 72) return 0;
  const ramp = ramps.find((r) => Math.abs(x - r.x) < r.width / 2 && Math.abs(z - r.z) < r.run);
  if (!ramp) return 0;
  const t = 1 - Math.abs(z - ramp.z) / ramp.run;
  return t * t * ramp.height;
}

export function swell(x: number, z: number, time: number) {
  const edge = clamp(Math.min(68 - Math.abs(x), z - 73, 102 - z) / 4, 0, 1);
  if (!edge) return 0;
  const phase = x * 0.36 + time * 1.8 + Math.sin(z * 0.24) * 0.52;
  const crest = (1 + Math.cos(phase)) * 0.5;
  return edge * (0.15 + 1.08 * crest * crest + 0.09 * Math.sin(z * 0.61 + time * 2));
}

export type Landing = { score: number; name: string };

export class Stunts {
  private velocity = 0;
  private airborne = 0;
  private fromRamp = false;
  private trick: { pitch: number; roll: number; start: number; duration: number } | null = null;
  landed: Landing | null = null;
  get flying() {
    return this.airborne > 0;
  }

  reset() {
    this.airborne = 0;
    this.velocity = 0;
    this.fromRamp = false;
    this.trick = null;
    this.landed = null;
  }

  step(p: Pose, ground: number, input: Input, dt: number) {
    const surfing = p.mode === "surf";
    const onRamp = !surfing && p.x >= 118 && p.x <= 157 && p.z >= 52 && p.z <= 72;
    const slope = (ground - p.y) / dt;
    if (!this.flying && (input.jump || (onRamp && this.velocity > 2 && slope < this.velocity * 0.4))) {
      this.fromRamp = onRamp && p.y > 0.8;
      this.velocity = this.fromRamp
        ? clamp(this.velocity + 2, 6, 9.8)
        : surfing
          ? 8.4
          : p.mode === "car"
            ? 6.5
            : 7.3;
      this.airborne = dt;
    } else if (!this.flying) {
      this.velocity = clamp(slope, -12, 11);
      p.y = ground;
      const pitch = Math.abs(p.speed) > 0.5 ? clamp(-Math.atan(this.velocity / p.speed), -0.65, 0.65) : 0;
      p.pitch = (p.pitch ?? 0) + (pitch - (p.pitch ?? 0)) * ease(14, dt);
      p.roll = (p.roll ?? 0) + ((surfing ? 0.34 * input.right : 0) - (p.roll ?? 0)) * ease(8, dt);
      return;
    } else if (input.jump && !this.trick && this.velocity > -3.6) {
      const roll = Math.abs(input.right) > 0.18 ? Math.sign(input.right) : 0;
      const pitch = roll && !input.boost ? 0 : input.forward < -0.5 ? -1 : 1;
      const landingHeight = surfing ? 1.32 : ground;
      const duration = clamp(
        ((this.velocity + Math.sqrt(this.velocity ** 2 + 34 * Math.max(0, p.y - landingHeight))) / 17) * 0.88,
        0.31,
        0.67,
      );
      this.trick = {
        pitch,
        roll,
        start: this.airborne,
        duration,
      };
    }
    this.airborne += dt;
    this.velocity -= 17 * dt;
    p.y += this.velocity * dt;
    const trick = this.trick;
    p.pitch = -this.velocity * 0.032;
    p.roll = 0;
    let complete = false;
    if (trick) {
      const progress = clamp((this.airborne - trick.start) / trick.duration, 0, 1);
      complete = progress >= 1;
      if (!complete) {
        const turn = Math.PI * 2 * progress * progress * (3 - 2 * progress);
        p.pitch += trick.pitch * turn;
        p.roll = trick.roll * turn;
      }
    }
    if (p.y > ground && this.velocity > -20) return;
    if (this.fromRamp || trick) {
      let name = "Ramp jump";
      if (trick) {
        if (!complete) name = "Missed landing";
        else if (trick.pitch && trick.roll) name = "Corkscrew";
        else if (trick.roll) name = "Barrel roll";
        else name = trick.pitch > 0 ? "Front flip" : "Backflip";
      }
      const score =
        trick && !complete
          ? 0
          : Math.round(this.airborne * 100) + (complete ? 250 : 0) + (this.fromRamp ? 100 : 0);
      this.landed = { name, score };
    }
    this.airborne = this.velocity = p.pitch = p.roll = 0;
    this.trick = null;
    p.y = ground;
  }
}
