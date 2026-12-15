import {
  BackSide,
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  Group,
  Line,
  LineBasicMaterial,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Sphere,
  Vector3,
  type Raycaster,
  type Scene,
} from "three";
import { Shapes } from "./city/shapes";
import { airspeed, drop, panels, route, seams, span, streamer } from "./towpath";
import { towplane } from "./towplane";
import type { Point, Studio, Winner } from "./types";
import { emblem, graphic, printName, standings } from "./weekly-display";

function banner() {
  const flag = graphic(1600, 320);
  function paint(leader: Studio | undefined) {
    const key = leader ? JSON.stringify([leader.name, leader.color, leader.banner, leader.votes]) : "vacant";
    flag.paint(key, leader ? [leader] : [], (ctx, images) => {
      const navy = "#0a2934";
      ctx.fillStyle = navy;
      ctx.fillRect(0, 0, 1600, 320);
      ctx.fillStyle = "#ffbe36";
      ctx.fillRect(0, 0, 1600, 14);
      ctx.fillRect(0, 306, 1600, 14);
      ctx.fillRect(0, 0, 20, 320);
      ctx.fillRect(1280, 0, 320, 320);
      if (leader) {
        emblem(ctx, images, leader, 64, 56, 208);
      } else {
        ctx.fillStyle = "#ffbe36";
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
          const r = i % 2 ? 50 : 108,
            a = (i * Math.PI) / 5;
          ctx.lineTo(162 + r * Math.sin(a), 159 - r * Math.cos(a));
        }
        ctx.fill();
      }
      ctx.fillStyle = "#ffcf68";
      ctx.font = "bold 56px Arial,sans-serif";
      ctx.fillText(leader ? "#1 THIS WEEK" : "MARCEL WORLD", 316, 87);
      ctx.fillStyle = "#fffdf4";
      ctx.font = "900 128px Arial,sans-serif";
      printName(ctx, leader?.name ?? "Vote this week", 312, 206, 916);
      ctx.textAlign = "center";
      ctx.fillStyle = navy;
      ctx.font = "900 132px Arial,sans-serif";
      ctx.fillText(leader ? String(leader.votes) : "TOP", 1440, 125, 260);
      ctx.font = "900 68px Arial,sans-serif";
      ctx.fillText(leader ? (leader.votes === 1 ? "VOTE" : "VOTES") : "TEN", 1440, 238);
    });
  }
  return { ...flag, paint };
}

export function createAirshow(scene: Scene) {
  const root = new Group();
  root.name = "Weekly flyover";
  const shapes = new Shapes();
  const { plane, hub } = towplane(shapes);
  const cloth = streamer();
  const flag = banner();
  const reverse = flag.texture.clone();
  reverse.repeat.x = -1;
  reverse.offset.x = 1;
  const geo = new PlaneGeometry(span, drop, panels, seams);
  const vertices = new BufferAttribute(cloth.positions, 3).setUsage(DynamicDrawUsage);
  const colors = new BufferAttribute(cloth.shades, 3).setUsage(DynamicDrawUsage);
  geo.setAttribute("position", vertices);
  geo.setAttribute("color", colors);
  geo.boundingSphere = new Sphere(cloth.center, span * 0.6);
  const face = new Mesh(geo, new MeshBasicMaterial({ map: flag.texture, vertexColors: true }));
  const back = new Mesh(geo, new MeshBasicMaterial({ map: reverse, vertexColors: true, side: BackSide }));
  const cable = new BufferGeometry();
  const rope = new BufferAttribute(new Float32Array(14 * 3), 3).setUsage(DynamicDrawUsage);
  cable.setAttribute("position", rope);
  const line = new Line(cable, new LineBasicMaterial({ color: "#46281d" }));
  line.frustumCulled = false;
  root.add(plane, face, back, line);
  scene.add(root);
  const after = new Vector3(),
    before = new Vector3(),
    tangent = new Vector3(),
    tail = new Vector3(),
    fork = new Vector3();
  const tow = new Vector3();
  let leader = false;

  const refresh: (studios: Studio[], winners: Winner[]) => void = (studios) => {
    const first = standings(studios).find((s) => s.rank === 1);
    leader = !!first;
    flag.paint(first);
    reverse.needsUpdate = true;
  };

  function update(time: number, _dt: number, position: Point) {
    const s = airspeed * time + 6;
    route(s, plane.position);
    root.visible = Math.hypot(plane.position.x - position.x, plane.position.z - position.z) < 330;
    if (!root.visible) return;
    route(s - 5, before);
    route(s + 5, after);
    tangent.subVectors(after, before).normalize();
    const turn =
      (after.z + before.z - 2 * plane.position.z) * tangent.x -
      (after.x + before.x - 2 * plane.position.x) * tangent.z;
    const bank = Math.atan2(turn * airspeed * airspeed, 25 * 9.81);
    plane.rotation.set(bank, -Math.atan2(tangent.z, tangent.x), Math.asin(tangent.y), "YZX");
    hub.rotation.x = time * 83;
    cloth.update(s, time);
    vertices.needsUpdate = colors.needsUpdate = true;
    tail.set(-4.4, 0.2, 0).applyQuaternion(plane.quaternion).add(plane.position);
    fork.lerpVectors(cloth.top, cloth.bottom, 0.5).lerp(tail, 0.33);
    for (let i = 0; i <= 10; i++) {
      const u = i / 10;
      tow.lerpVectors(tail, fork, u);
      rope.setXYZ(i, tow.x, tow.y - u * (1 - u) * 0.95, tow.z);
    }
    cloth.top.toArray(rope.array, 33);
    cloth.bottom.toArray(rope.array, 36);
    fork.toArray(rope.array, 39);
    rope.needsUpdate = true;
  }

  refresh([], []);
  return {
    position: cloth.center,
    refresh,
    update,
    pick(ray: Raycaster) {
      if (!root.visible || !ray.intersectObjects([face, back, plane], true).length) return null;
      return leader ? ("leader" as const) : ("board" as const);
    },
    dispose() {
      scene.remove(root);
      shapes.dispose();
      line.material.dispose();
      face.material.dispose();
      back.material.dispose();
      cable.dispose();
      geo.dispose();
      reverse.dispose();
      flag.dispose();
    },
  };
}
