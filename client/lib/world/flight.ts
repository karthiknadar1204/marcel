import { clamp, ease, wrap, type Input } from "./dynamics";
import { skyline } from "./geography";
import type { Pose } from "./types";

export class Flight {
  private cruising = false;
  private altitude = 0;
  private returning = false;
  private steering = 0;

  reset(p: Pose) {
    this.cruising = p.y > 0.1;
    this.altitude = p.y > 21 ? p.y : 32;
    this.returning = false;
    this.steering = 0;
  }

  step(p: Pose, input: Input, dt: number) {
    const plane = p.mode === "plane";
    const lift = input.lift ?? 0;
    const onStrip = Math.abs(p.x - 193) < 13 && Math.abs(p.z) < 84;
    const onPad = Math.hypot(p.x - 148, p.z + 49) < 10;
    const throttle = input.brake ? -1 : input.forward;
    if (!this.cruising && (throttle > 0 || lift > 0)) {
      if (!plane || p.speed > 15) this.cruising = true;
    }
    if (plane) {
      const target = this.cruising
        ? throttle < 0
          ? 13
          : throttle > 0
            ? input.boost
              ? 46
              : 31
            : 19
        : Math.max(0, throttle) * 21;
      p.speed += clamp(target - p.speed, -dt * 19, dt * 11);
    } else {
      const target = input.brake ? 0 : input.forward * (input.forward < 0 ? 9 : input.boost ? 30 : 20);
      p.speed += (target - p.speed) * ease(3, dt);
      if (Math.abs(p.speed) < 0.005) p.speed = 0;
    }
    if (!this.cruising) {
      if (plane) p.z = clamp(p.z + Math.cos(p.yaw) * p.speed * dt, -83, 83);
      else p.speed = 0;
      p.pitch = p.roll = 0;
      return;
    }
    const atField = plane ? onStrip : onPad;
    if (lift) this.altitude = clamp(this.altitude + lift * dt * 20, atField ? 0 : 26, 68);
    if (!atField) this.altitude = Math.max(this.altitude, 26);
    const clearance = skyline(p);
    const targetHeight = clearance ? Math.max(this.altitude, 26 + 31 * clearance) : this.altitude;
    const climb = clamp((targetHeight - p.y) * 1.7, -12, 14);
    p.y += climb * dt;
    if (atField && p.y < 0.4 && this.altitude === 0) {
      this.cruising = false;
      this.steering = 0;
      p.speed = p.y = p.pitch = p.roll = 0;
      p.yaw = plane ? (p.z > 0 ? Math.PI : 0) : -Math.PI / 2;
      this.altitude = 32;
      return;
    }
    const margin = plane ? Math.max(15, p.speed * 0.76) : 6;
    const edge = 516 - Math.max(Math.abs(p.x), Math.abs(p.z));
    const inward = Math.atan2(76 - p.x, -p.z);
    const delta = wrap(inward - p.yaw);
    if (edge < margin && Math.abs(delta) > 1.28) this.returning = true;
    if (this.returning && Math.abs(delta) < 0.32) this.returning = false;
    const lifted = p.y > 9;
    const steer = this.returning ? clamp(-delta * 2.2, -1, 1) : input.right;
    const rate = this.returning ? 2.25 : plane ? 1.48 : 1.94;
    this.steering += ((lifted ? steer : 0) - this.steering) * ease(this.returning ? 20 : plane ? 9 : 12, dt);
    if (lifted) p.yaw = wrap(p.yaw - this.steering * rate * dt);
    const travel = plane || lifted ? p.speed * dt : 0;
    p.x = clamp(p.x + Math.sin(p.yaw) * travel, -516, 516);
    p.z = clamp(p.z + Math.cos(p.yaw) * travel, -516, 516);
    const pitch = plane ? -climb * 0.019 : p.speed * 0.009;
    p.pitch = (p.pitch ?? 0) + (pitch - (p.pitch ?? 0)) * ease(5, dt);
    p.roll = (p.roll ?? 0) + ((lifted ? steer : 0) * (plane ? 0.68 : 0.28) - (p.roll ?? 0)) * ease(5.7, dt);
  }
}
