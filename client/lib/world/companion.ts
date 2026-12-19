import type { Group } from "three";
import { Model } from "./actors/model";
import type { Pose, Profile } from "./types";

const coats = { mint: "#35c9a1", sky: "#5fa4f8", coral: "#ff7459" };
type Finish = Profile["companion"];

function courier(color: string) {
  const model = new Model();
  const body = model.body;
  body.rounded(color, [0, 0, 0], [0.44, 0.33, 0.36]);
  body.rounded("#faf6eb", [0, -0.1, 0], [0.42, 0.17, 0.32]);
  body.rounded("#173048", [0, 0.03, 0.15], [0.36, 0.19, 0.13]);
  body.tube("#273650", [0, 0.21, 0], [0.025, 0.13, 0.025]);
  body.oval("#ffdb82", [0, 0.29, 0], [0.09, 0.09, 0.09]);
  const wings = [-1, 1].map((side) => {
    body.oval("#bcf8fd", [0.073 * side, 0.045, 0.214], [0.044, 0.077, 0.022]);
    const wing = body.joint(side * 0.2, 0.01, 0);
    wing.rounded("#fff9ea", [side * 0.095, 0, 0], [0.21, 0.066, 0.15]);
    wing.rounded(color, [side * 0.18, 0.01, 0], [0.05, 0.071, 0.14]);
    return wing;
  });
  return { ...model.build(1.25), wings };
}

export function createCompanion(root: Group, initial: Finish) {
  let current: Finish;
  let drone: ReturnType<typeof courier> | undefined;
  function set(next: Finish) {
    if (current === next) return;
    current = next;
    drone?.dispose();
    drone = next && next !== "none" ? courier(coats[next]) : undefined;
    if (drone) root.add(drone.mesh);
  }
  set(initial);
  return {
    set,
    update(pose: Pose, time: number, turn: number, first: boolean) {
      if (!drone) return;
      const { mesh, wings } = drone;
      mesh.visible = !first && (pose.mode === "walk" || pose.mode === "skate");
      if (!mesh.visible) return;
      const dancing = pose.emote === "dance";
      const beat = Math.sin(time * (dancing ? 8 : 3));
      mesh.position.set(0.79 + turn * 0.15, 1.24 + beat * (dancing ? 0.24 : 0.08), -0.25 - Math.min(0.8, Math.abs(pose.speed) * 0.1));
      mesh.rotation.set(0.1, dancing ? time * 4 : -0.45 + beat * 0.17, -turn * 0.26);
      wings[0].rotation.z = Math.sin(time * 12) * 0.37;
      wings[1].rotation.z = -wings[0].rotation.z;
    },
    dispose() { drone?.dispose(); },
  };
}
