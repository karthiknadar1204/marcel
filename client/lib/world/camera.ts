import { MathUtils, PerspectiveCamera } from "three";
import type { Controls } from "./controls";
import { isAircraft } from "./geography";
import { bridges } from "./region";
import { buildings } from "./layout";
import { clamp, ease, wrap, type Motion } from "./motion";
import type { Obstacle, Pose } from "./types";

export type CameraMode = "isometric" | "chase" | "first";
type Frame = { distance: number; elevation: number; fov: number; lead: number };

const street: Frame = { distance: 42, elevation: 0.61, fov: 30, lead: 0.17 };
const walking: Frame = { distance: 4.4, elevation: 0.28, fov: 52, lead: 0.09 };
const driving: Frame = { distance: 8.6, elevation: 0.31, fov: 55, lead: 0.12 };
const cruising: Frame = { distance: 22, elevation: 0.59, fov: 42, lead: 0.15 };
const flying: Frame = { distance: 13, elevation: 0.27, fov: 52, lead: 0.08 };
const cockpit: Frame = { distance: 0, elevation: 0.04, fov: 74, lead: 0 };

function framing(view: CameraMode, mode: Pose["mode"]) {
  if (view === "first") return cockpit;
  if (mode === "glide" || isAircraft(mode)) return flying;
  if (mode === "walk" || mode === "skate") return view === "isometric" ? street : walking;
  return view === "isometric" ? cruising : driving;
}

function underpass(p: Pose) {
  if (p.mode !== "boat" && p.mode !== "surf") return 0;
  for (const span of bridges) {
    const alongX = span.w > span.d;
    const along = Math.abs(alongX ? p.x - span.x : p.z - span.z);
    const across = Math.abs(alongX ? p.z - span.z : p.x - span.x);
    const center = Math.max(span.w, span.d) * 0.24;
    if (across > 32 || along > center + 7) continue;
    return (1 - MathUtils.smoothstep(across, 13, 32)) * (1 - MathUtils.smoothstep(along, center, center + 7));
  }
  return 0;
}

function clearance(
  boxes: Obstacle[], p: Pose, dx: number, dz: number, reach: number, pitch: number, margin: number,
) {
  const absX = Math.abs(dx);
  const absZ = Math.abs(dz);
  const inverseX = 1 / Math.max(absX, 1e-7);
  const inverseZ = 1 / Math.max(absZ, 1e-7);
  let angle = 0;
  for (const b of boxes) {
    if (b.w < 2.7 || b.d < 2.7) continue;
    const x = b.x - p.x;
    const z = b.z - p.z;
    const halfW = b.w * 0.5;
    const halfD = b.d * 0.5;
    if (Math.abs(x) > reach + halfW + margin || Math.abs(z) > reach + halfD + margin) continue;
    const top = (b.height ?? 5.6) - p.y;
    if (top <= 0) continue;
    const offset = x * dz - z * dx;
    const gap = Math.abs(offset) - halfW * absZ - halfD * absX;
    if (gap >= margin || x * dx + z * dz + halfW * absX + halfD * absZ <= 0) continue;
    const shift = Math.sign(offset) * Math.max(0, gap);
    const nearX = ((x - dz * shift) * Math.sign(dx) - halfW) * inverseX;
    const nearZ = ((z + dx * shift) * Math.sign(dz) - halfD) * inverseZ;
    const entry = Math.max(nearX, nearZ);
    if (entry <= 0 || entry >= reach + margin) continue;
    const fade = MathUtils.smoothstep(Math.max(gap, entry - reach), margin * 0.3, margin);
    const side = gap > 0 ? MathUtils.smoothstep(entry, 0, Math.min(2.5, 5 * gap)) : 1;
    angle = Math.max(angle, (Math.atan(top / entry) - pitch) * (1 - fade) * side);
  }
  return angle;
}

export class ChaseCamera {
  readonly lens = new PerspectiveCamera(30, 1, 0.055, 520);
  private outside: Exclude<CameraMode, "first"> = "chase";
  private distance = 0;
  private elevation = 0;
  private lead = 0;
  private focusY = 0;
  private yaw = 0;
  private lastX = 0;
  private lastZ = 0;
  private lateral = 0;
  private lookAhead = 0;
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
    const zoom = frame === street && controls.zoom > 1 ? 1 + 0.5 * (controls.zoom - 1) : controls.zoom;
    const speed = Math.abs(p.speed);
    const passage = this.first ? 0 : underpass(p);
    const normalReach = frame.distance * (frame === walking && zoom < 1 ? zoom ** 0.66 : zoom);
    const reach = MathUtils.lerp(normalReach, Math.min(7.5, normalReach), Math.sqrt(passage));
    const retreat = this.reset ? 1 : ease(10, dt);
    const changeView = this.distance > 1.1 && reach > 0 && !this.reset;
    this.distance = changeView
      ? this.distance * (reach / this.distance) ** retreat
      : MathUtils.lerp(this.distance, reach, retreat);
    this.yaw += wrap(motion.heading - this.yaw) * (this.reset || this.first ? 1 : ease(27, dt));
    const dx = -Math.sin(this.yaw);
    const dz = -Math.cos(this.yaw);
    const sideways = (p.x - this.lastX) * dz - (p.z - this.lastZ) * dx;
    const across = this.reset || dt <= 0 ? 0 : Math.min(speed, Math.abs(sideways) / dt);
    const look = motion.followCamera && frame === walking ? Math.sign(sideways) * Math.min(1, across / 4.3) : 0;
    this.lookAhead = this.reset ? 0 : MathUtils.damp(this.lookAhead, look, 7, dt);
    this.lateral = this.reset ? 0 : this.lateral + (across - this.lateral) * ease(17, dt);
    this.lastX = p.x;
    this.lastZ = p.z;
    const margin = 2.5 + clamp((this.lateral - 4.5) * 0.36, 0, 11);
    const base = frame.elevation + controls.pitch - 0.37;
    const lift = frame === flying ? 0.2 * Math.min(1, p.y / 29) : 0;
    const angle = clamp(base + lift + 0.24 * Math.max(0, zoom - 1), 0.08, 1.53);
    const extent = Math.max(reach, this.distance) * Math.cos(angle);
    const guard = (this.first && this.distance < 1.1) || (frame === flying && p.y > 24)
      ? 0
      : Math.max(
          clearance(buildings, p, dx, dz, extent, angle, margin),
          clearance(motion.obstacles, p, dx, dz, extent, angle, margin),
        );
    const outside = Math.min(angle + guard, 1.53);
    const target = this.first && !guard ? base : MathUtils.lerp(outside, Math.min(outside, 0.24), passage);
    const tilt = guard > 0 && target > this.elevation ? 21 : 10;
    this.elevation += (target - this.elevation) * (this.reset ? 1 : ease(tilt, dt));
    const lead = frame === walking ? frame.lead * Math.min(1, zoom) : frame.lead;
    this.lead += (lead - this.lead) * retreat;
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
    const extra = frame === street ? 16 : frame === walking ? 18 : 6;
    const fov = frame.fov + portrait * extra + Math.min(9, speed * 0.29);
    if (Math.abs(lens.fov - fov) > 0.01) {
      lens.fov += (fov - lens.fov) * retreat;
      lens.updateProjectionMatrix();
    }
    const pan = this.lookAhead * 0.08 * Math.min(1, lens.aspect) * Math.cos(this.elevation);
    lens.rotation.set(MathUtils.degToRad(lens.fov) * this.lead - this.elevation, this.yaw + Math.PI - pan, 0, "YXZ");
    this.hideActor = this.distance < (isAircraft(p.mode) ? 3.2 : 1.1);
    this.reset = false;
  }
}
