import { MathUtils, Path, Vector2, type Scene, type Vector3 } from "three";
import { createActor } from "./actors";
import { spawn } from "./layout";
import { wrap } from "./motion";
import type { Pose } from "./types";

function circuit(x: number, z: number, bend: number) {
  const path = new Path();
  path.moveTo(-x + bend, -z);
  path.lineTo(x - bend, -z);
  path.quadraticCurveTo(x, -z, x, -z + bend);
  path.lineTo(x, z - bend);
  path.quadraticCurveTo(x, z, x - bend, z);
  path.lineTo(-x + bend, z);
  path.quadraticCurveTo(-x, z, -x, z - bend);
  path.lineTo(-x, -z + bend);
  path.quadraticCurveTo(-x, -z, -x + bend, -z);
  return path;
}

function promenade(radius: number) {
  const path = new Path();
  path.absarc(0, 0, radius, 0, Math.PI * 2, false);
  return path;
}

type Route = {
  path: Path;
  mode: Pose["mode"];
  start: number;
  speed: number;
  style: string;
  color: string;
  hair: string;
  skin: string;
};

function resident(scene: Scene, route: Route) {
  const { path, mode, start, speed, style, color, hair, skin } = route;
  const actor = createActor({ name: "Resident", color, hair, skin, style, photo: "" });
  actor.root.name = "Port Marcel resident";
  scene.add(actor.root);
  const pose: Pose = { ...spawn, mode, y: mode === "boat" ? -0.18 : 0 };
  const length = path.getLength();
  const point = new Vector2(),
    ahead = new Vector2();
  const horizon = { walk: 36, skate: 41, car: 66, boat: 92, glide: 110, plane: 110, helicopter: 110, surf: 70 }[
    mode
  ];
  const direction = Math.sign(speed);
  let phase = start;
  let waveUntil = -10;
  let lateral = 0,
    side = 0;
  let visible = false;
  const clearance = mode === "car" || mode === "boat" ? 0 : mode === "skate" ? 0.27 : 0.35;

  function update(time: number, dt: number, player: Vector3) {
    path.getPoint(phase, point);
    const dx = player.x - point.x,
      dz = player.z - point.y;
    const distance = Math.hypot(dx, dz);
    actor.root.visible = distance < horizon;

    if (mode === "walk" && distance < 3.7 && distance > 1.4 && time - waveUntil > 10) {
      waveUntil = time + 1.25;
    }
    const greeting = time < waveUntil;
    if (!greeting) phase = (1 + phase + (dt * speed) / length) % 1;
    if (!actor.root.visible) {
      visible = false;
      return;
    }

    path.getPoint((1 + phase + (direction * 0.25) / length) % 1, ahead);
    const heading = Math.atan2(ahead.x - point.x, ahead.y - point.y);
    const target = greeting ? Math.atan2(dx, dz) : heading;
    pose.yaw += wrap(target - pose.yaw) * (visible ? 1 - Math.exp(-10 * dt) : 1);
    visible = true;
    if (distance >= 3) side = 0;
    if (!side && distance < 2.5) side = dx * Math.cos(heading) < dz * Math.sin(heading) ? 1 : -1;
    const offset = clearance * side * MathUtils.smoothstep(2.5 - distance, 0, 1.8);
    lateral = MathUtils.damp(lateral, offset, 9, dt);
    pose.x = point.x + lateral * Math.cos(heading);
    pose.z = point.y - lateral * Math.sin(heading);
    pose.emote = greeting ? "wave" : "";
    pose.speed = greeting ? 0 : Math.abs(speed);
    actor.update(pose, time + start * 17, dt);
  }

  return { update, dispose: actor.dispose };
}

export function createCrowd(scene: Scene) {
  const shops = circuit(44, 13.1, 2.7);
  const arcade = circuit(3.75, 52, 3.5);
  const routes: Route[] = [
    {
      path: promenade(4.8),
      mode: "walk",
      start: 0.46,
      speed: 1.47,
      style: "bun",
      color: "#25a8ac",
      hair: "#52332e",
      skin: "#df906e",
    },
    {
      path: promenade(9.44),
      mode: "skate",
      start: 0.92,
      speed: -4.2,
      style: "beanie",
      color: "#efb23b",
      hair: "#213145",
      skin: "#945844",
    },
    {
      path: shops,
      mode: "walk",
      start: 0.14,
      speed: 1.84,
      style: "bob",
      color: "#be75cf",
      hair: "#8a4a32",
      skin: "#ebac7c",
    },
    {
      path: shops,
      mode: "walk",
      start: 0.57,
      speed: 2.04,
      style: "short",
      color: "#3691ed",
      hair: "#fff3b5",
      skin: "#f3bb94",
    },
    {
      path: circuit(49.6, 8.4, 2.2),
      mode: "skate",
      start: 0.12,
      speed: 6.7,
      style: "curls",
      color: "#e05877",
      hair: "#302c45",
      skin: "#834a37",
    },
    {
      path: arcade,
      mode: "walk",
      start: 0.11,
      speed: 1.71,
      style: "cap",
      color: "#58ac69",
      hair: "#353146",
      skin: "#e8a97c",
    },
    {
      path: arcade,
      mode: "walk",
      start: 0.65,
      speed: 1.36,
      style: "bob",
      color: "#d44046",
      hair: "#f1bb64",
      skin: "#f8b99d",
    },
    {
      path: circuit(53.4, 29.4, 3.5),
      mode: "car",
      start: 0.1,
      speed: 8.4,
      style: "short",
      color: "#269eaf",
      hair: "#39313a",
      skin: "#d99271",
    },
    {
      path: circuit(56.6, 32.6, 6.7),
      mode: "car",
      start: 0.75,
      speed: -9.2,
      style: "curls",
      color: "#f0b033",
      hair: "#342233",
      skin: "#825446",
    },
    {
      path: circuit(82, 82, 19),
      mode: "boat",
      start: 0.65,
      speed: -11.8,
      style: "cap",
      color: "#e86c47",
      hair: "#583932",
      skin: "#b36c5e",
    },
  ];
  const locals = routes.map((route) => resident(scene, route));
  return {
    update(time: number, dt: number, position: Vector3) {
      for (const local of locals) local.update(time, dt, position);
    },
    dispose() {
      for (const local of locals) local.dispose();
    },
  };
}
