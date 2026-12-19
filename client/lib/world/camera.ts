import { MathUtils, PerspectiveCamera } from "three";
import type { Controls } from "./controls";
import { isAircraft } from "./geography";
import { buildings } from "./layout";
import { clamp, ease, wrap, type Motion } from "./motion";
import type { Obstacle, Pose } from "./types";

export type CameraMode = "isometric" | "chase" | "first";
type Frame = { distance: number; elevation: number; fov: number; lead: number };

const street: Frame = { distance: 42, elevation: 0.61, fov: 30, lead: 0.17 };
const walking: Frame = { distance: 6.55, elevation: 0.37, fov: 54, lead: 0.12 };
const driving: Frame = { distance: 10, elevation: 0.35, fov: 54, lead: 0.13 };
const cruising: Frame = { distance: 22, elevation: 0.59, fov: 42, lead: 0.15 };
const flying: Frame = { distance: 13, elevation: 0.27, fov: 52, lead: 0.08 };
const cockpit: Frame = { distance: 0, elevation: 0.04, fov: 74, lead: 0 };

function framing(view: CameraMode, mode: Pose["mode"]) {
  if (view === "first") return cockpit;
  if (mode === "glide" || isAircraft(mode)) return flying;
  if (mode === "walk" || mode === "skate") return view === "isometric" ? street : walking;
  return view === "isometric" ? cruising : driving;
}

function clearance(boxes: Obstacle[], p: Pose, dx: number, dz: number, reach: number) {
  const inverseX = 1 / (Math.abs(dx) < 1e-7 ? 1e-7 : dx);
  const inverseZ = 1 / (Math.abs(dz) < 1e-7 ? 1e-7 : dz);
  let slope = 0;
  for (const b of boxes) {
    if (b.w < 3 || b.d < 3) continue;
    const x = b.x - p.x;
    const z = b.z - p.z;
    const halfW = b.w * 0.5;
    const halfD = b.d * 0.5;
    if (Math.abs(x) > reach + halfW || Math.abs(z) > reach + halfD) continue;
    const top = (b.height ?? 5.6) - p.y;
    if (top <= 0) continue;
    const nearX = x * inverseX - halfW * Math.abs(inverseX);
    const farX = x * inverseX + halfW * Math.abs(inverseX);
    const nearZ = z * inverseZ - halfD * Math.abs(inverseZ);
    const farZ = z * inverseZ + halfD * Math.abs(inverseZ);
    const entry = Math.max(nearX, nearZ);
    if (entry <= 0 || entry > Math.min(farX, farZ, reach)) continue;
    slope = Math.max(slope, top / entry);
  }
  return Math.atan(slope);
}

export class ChaseCamera {
  readonly lens = new PerspectiveCamera(30, 1, 0.055, 520);
  private outside: Exclude<CameraMode, "first"> = "isometric";
  private distance = 0;
  private elevation = 0;
  private lead = 0;
  private focusY = 0;
  private yaw = 0;
  hideActor = false;
  first = false;
  reset = true;

  get mode(): CameraMode {
    return this.first ? "first" : this.outside;
  }

  setMode(mode: CameraMode) {
    this.first = mode === "first";
    if (mode !== "first") this.outside = mode;
  }

  follow(motion: Motion, controls: Pick<Controls, "pitch" | "zoom">, dt: number) {
    const p = motion.pose;
    const frame = framing(this.mode, p.mode);
    const { lens } = this;
    const zoom = Math.min(controls.zoom, frame === street ? 2.4 : 3.8);
    const speed = Math.abs(p.speed);
    const reach = frame.distance * zoom;
    const retreat = this.reset ? 1 : ease(10, dt);
    this.distance += (reach - this.distance) * retreat;
    this.yaw += wrap(motion.heading - this.yaw) * (this.reset || this.first ? 1 : ease(27, dt));
    const dx = -Math.sin(this.yaw);
    const dz = -Math.cos(this.yaw);
    const base = frame.elevation + controls.pitch - 0.37;
    const lift = frame === flying ? 0.2 * Math.min(1, p.y / 29) : 0;
    const angle = base + lift + 0.24 * Math.max(0, zoom - 1);
    const extent = reach * Math.cos(angle);
    const guard = this.first || frame === flying
      ? 0
      : Math.max(clearance(buildings, p, dx, dz, extent), clearance(motion.obstacles, p, dx, dz, extent));
    const target = this.first ? base : clamp(Math.max(guard, angle), 0.08, 1.53);
    const tilt = guard > this.elevation ? 21 : 10;
    this.elevation += (target - this.elevation) * (this.reset ? 1 : ease(tilt, dt));
    this.lead += (frame.lead - this.lead) * retreat;
    const height = p.y + (this.first ? 1.62 : 1);
    const damp = this.first ? 35 : frame === street ? 7 : 13;
    this.focusY += (height - this.focusY) * (this.reset ? 1 : ease(damp, dt));
    const horizontal = this.distance * Math.cos(this.elevation);
    lens.position.set(
      p.x + dx * horizontal,
      this.focusY + this.distance * Math.sin(this.elevation),
      p.z + dz * horizontal,
    );

    const portrait = MathUtils.smoothstep(1 - lens.aspect, 0, 0.58);
    const extra = frame === street ? 16 : 6;
    const fov = frame.fov + portrait * extra + Math.min(9, speed * 0.29);
    if (Math.abs(lens.fov - fov) > 0.01) {
      lens.fov += (fov - lens.fov) * retreat;
      lens.updateProjectionMatrix();
    }
    lens.rotation.set(MathUtils.degToRad(lens.fov) * this.lead - this.elevation, this.yaw + Math.PI, 0, "YXZ");
    this.hideActor = this.distance < (isAircraft(p.mode) ? 3.2 : 1.1);
    this.reset = false;
  }
}
