import { PerspectiveCamera, Vector3 } from "three";
import { lots, neighbourhoods, spawn } from "./layout";
import { airspeed, route, span, towLength } from "./towpath";
import type { Player, Studio } from "./types";

const landmarks = [
  { name: "Fountain Square", x: 0, z: 0, distance: 44, height: 23 },
  { name: "Sunset Beach", x: 29, z: 62, distance: 51, height: 16 },
  { name: "Marcel Airport", x: 157, z: 0, distance: 73, height: 28 },
  { name: "Stunt park", x: 138, z: 60, distance: 40, height: 14 },
  { name: "Pine Harbor", x: 4, z: -320, distance: 110, height: 61 },
  { name: "Copper Canyon", x: 370, z: 30, distance: 95, height: 62 },
  ...neighbourhoods.map(({name, x, z}) => ({name, x, z, distance: 58, height: 29})),
];

type Shot =
  | { kind: "place"; name: string; place: typeof landmarks[number] }
  | { kind: "studio"; name: string; studio: Studio }
  | { kind: "air"; name: string }
  | { kind: "player"; name: string; player: Player };

export function programme(studios: Studio[], players: Player[]): Shot[] {
  const list: Shot[] = [];
  for (let i = 0; i < Math.max(studios.length, landmarks.length, players.length); i++) {
    if (landmarks[i]) list.push({ kind: "place", name: landmarks[i].name, place: landmarks[i] });
    if (studios[i]) list.push({ kind: "studio", name: studios[i].name, studio: studios[i] });
    if (i === 0) list.push({ kind: "air", name: "Banner flight" });
    if (players[i]) list.push({ kind: "player", name: players[i].profile.name, player: players[i] });
  }
  return list;
}

export function shotKey(shot: Shot) {
  if (shot.kind === "player") return shot.kind + shot.player.id;
  if (shot.kind === "studio") return shot.kind + shot.studio.slug;
  return shot.kind + shot.name;
}

export function createDirector() {
  const lens = new PerspectiveCamera(42, 1, 0.14, 750);
  const focus = { ...spawn };
  const target = new Vector3();
  const aim = new Vector3();
  const offset = new Vector3();
  const forward = new Vector3();
  const previous = new Vector3();
  let last = "";
  function frame(shot: Shot, seconds: number, elapsed: number, delta: number) {
    const progress = Math.min(1, seconds / 12);
    const wide = Math.min(1.75, Math.max(1, 1.32 / lens.aspect));
    if (shot.kind === "place") {
      const { x, z, height, distance } = shot.place;
      const angle = (progress - 0.5) * 0.74;
      aim.set(x, 2, z);
      offset.set(Math.sin(angle) * distance, height, Math.cos(angle) * distance).multiplyScalar(wide);
    } else if (shot.kind === "studio") {
      const lot = lots[shot.studio.slot];
      aim.set(lot.x, 2.5, lot.z + lot.dir * 2);
      offset.set((progress - 0.5) * 8, 6, lot.dir * 16).multiplyScalar(wide);
    } else if (shot.kind === "air") {
      const lead = airspeed * elapsed + 6;
      const center = lead - (towLength + span / 2) * 0.64;
      route(center, aim);
      route(center - 5, previous);
      route(center + 5, forward).sub(previous).normalize();
      offset.set(-forward.z, 0.28, forward.x).multiplyScalar(63 * Math.min(2.75, Math.max(1, 1.18 / lens.aspect)));
      aim.y -= 1.8;
    } else {
      const {x, y, z, yaw} = shot.player.pose;
      aim.set(x, y + 1.2, z);
      offset.set(-Math.sin(yaw) * 11, 9, -Math.cos(yaw) * 11);
    }
    const id = shotKey(shot);
    const cut = id !== last || target.distanceToSquared(aim) > 30 ** 2;
    const amount = cut ? 1 : 1 - Math.exp(-delta * 8);
    target.lerp(aim, amount);
    lens.position.lerp(offset.add(aim), amount);
    lens.lookAt(target);
    last = id;
    focus.x = target.x;
    focus.y = target.y;
    focus.z = target.z;
    return focus;
  }
  return { frame, lens };
}
