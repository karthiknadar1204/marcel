import { PerspectiveCamera, Vector3 } from "three";
import { isAircraft } from "./geography";
import { buildings } from "./layout";
import { clamp, ease, isVehicle } from "./motion";
import type { Motion } from "./motion";
import type { Controls } from "./controls";

export class ChaseCamera {
  readonly lens = new PerspectiveCamera(54, 1, 0.055, 520);
  private pivot = new Vector3();
  private desired = new Vector3();
  private zoom = 1;
  private pitch = 0.37;
  private focusY = 0;
  first = false;
  reset = true;

  follow(motion: Motion, controls: Controls, dt: number) {
    const p = motion.pose;
    const fast = isVehicle(p.mode);
    const flying = p.mode === "glide" || isAircraft(p.mode);
    const eye = this.first;
    const response = this.reset ? 1 : ease(14, dt);
    this.zoom += (controls.zoom - this.zoom) * response;
    this.pitch += (controls.pitch + (flying ? 0.24 * Math.min(1, p.y / 29) : 0) - this.pitch) * response;
    this.focusY += (p.y - this.focusY) * (eye ? 1 : response);
    const pitch = eye ? this.pitch - 0.33 : clamp(this.pitch + Math.max(0, this.zoom - 1) * 0.24, 0.03, 1.33);
    const x = Math.sin(motion.heading),
      z = Math.cos(motion.heading);
    const distance = eye ? 0 : (flying ? 12 : fast ? 8.6 : 6.55) * this.zoom;
    const flat = distance * Math.cos(pitch);
    this.pivot.set(p.x, this.focusY + (eye ? 1.62 : 1.15), p.z);
    this.desired.set(-x * flat, Math.sin(pitch) * distance, -z * flat).add(this.pivot);
    if (!eye && !flying && distance < 20) {
      let safe = 1;
      for (let i = 1; i <= 12; i++) {
        const t = i / 12;
        const cx = p.x - x * flat * t,
          cz = p.z - z * flat * t;
        if (
          motion.obstacles.some(
            (b) => b.w > 6 && b.d > 4 && Math.abs(cx - b.x) < b.w / 2 + 0.3 && Math.abs(cz - b.z) < b.d / 2 + 0.3,
          ) ||
          buildings.some((b) => Math.abs(cx - b.x) < b.w / 2 + 0.4 && Math.abs(cz - b.z) < b.d / 2 + 0.4)
        ) {
          safe = Math.max(0.15, (i - 1) / 12);
          break;
        }
      }
      if (safe < 1) {
        this.desired.x = p.x - x * flat * safe;
        this.desired.z = p.z - z * flat * safe;
        this.desired.y = Math.max(this.desired.y, 3.1);
      }
    }
    const lens = this.lens;
    lens.position.lerp(this.desired, this.reset || eye ? 1 : ease(25, dt));
    if (eye) lens.lookAt(p.x + x * Math.cos(pitch), this.pivot.y - Math.sin(pitch), p.z + z * Math.cos(pitch));
    else
      lens.lookAt(
        p.x,
        this.pivot.y + (flying ? 0.3 : 0.88) * Math.min(1, flat / 6, lens.position.distanceTo(this.pivot) / 6),
        p.z,
      );
    const fov = (eye ? 74 : 54) + Math.min(10, Math.abs(p.speed) * 0.44);
    if (Math.abs(lens.fov - fov) > 0.04) {
      lens.fov += (fov - lens.fov) * response;
      lens.updateProjectionMatrix();
    }
    this.reset = false;
  }
}
