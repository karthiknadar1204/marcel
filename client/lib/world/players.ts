import { CanvasTexture, Group, Sprite, SpriteMaterial, SRGBColorSpace } from "three";
import { createReaction } from "./reactions";
import { createActor } from "./actors";
import { distance } from "./layout";
import { ease, wrap } from "./motion";
import type { Player, Pose } from "./types";

function nameTag(name: string) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 80;
  const ctx = c.getContext("2d")!;
  ctx.font = "600 36px system-ui";
  const w = Math.min(510, ctx.measureText(name).width + 52);
  ctx.fillStyle = "rgba(15,26,40,0.8)";
  ctx.beginPath();
  ctx.roundRect((512 - w) / 2, 4, w, 72, 36);
  ctx.fill();
  ctx.textAlign = "center";
  ctx.fillStyle = "#fff";
  ctx.fillText(name, 256, 52, 460);
  const texture = new CanvasTexture(c);
  texture.colorSpace = SRGBColorSpace;
  const label = new Sprite(new SpriteMaterial({ map: texture, depthWrite: false }));
  label.position.y = 2.35;
  label.scale.set(3.2, 0.5, 1);
  return label;
}

function peer(player: Player) {
  const actor = createActor(player.profile);
  const reaction = createReaction(actor.root);
  const tag = nameTag(player.profile.name);
  actor.root.add(tag);
  const pose = { ...player.pose };
  let target = player.pose;
  return {
    root: actor.root,
    react: reaction.show,
    move(next: Pose) {
      target = next;
    },
    update(t: number, dt: number, local: Pose) {
      actor.root.visible =
        target.district === local.district &&
        target.room === local.room &&
        distance(target, local) < (local.y > 10 || target.y > 10 ? 125 : 54);
      if (!actor.root.visible) return;
      const blend = distance(pose, target) > 5 ? 1 : ease(16, dt);
      pose.x += (target.x - pose.x) * blend;
      pose.z += (target.z - pose.z) * blend;
      pose.y += (target.y - pose.y) * blend;
      pose.yaw += wrap(target.yaw - pose.yaw) * blend;
      pose.speed = target.speed;
      pose.pitch = (pose.pitch ?? 0) + wrap((target.pitch ?? 0) - (pose.pitch ?? 0)) * blend;
      pose.roll = (pose.roll ?? 0) + wrap((target.roll ?? 0) - (pose.roll ?? 0)) * blend;
      tag.position.y = ["glide", "plane", "helicopter"].includes(target.mode) ? 3.8 : 2.35;
      pose.mode = target.mode;
      pose.carColor = target.carColor;
      pose.emote = target.emote;
      reaction.animate(tag.position.y + 0.9);
      actor.update(pose, t, dt);
    },
    dispose() {
      reaction.clear();
      tag.material.map?.dispose();
      tag.material.dispose();
      actor.root.removeFromParent();
      actor.dispose();
    },
  };
}

export function createPlayers() {
  const root = new Group();
  const players = new Map<string, ReturnType<typeof peer>>();
  function leave(id: string) {
    players.get(id)?.dispose();
    players.delete(id);
  }
  return {
    root,
    join(player: Player) {
      leave(player.id);
      const remote = peer(player);
      players.set(player.id, remote);
      root.add(remote.root);
    },
    move(id: string, pose: Pose) {
      players.get(id)?.move(pose);
    },
    react(id: string, text: string) { players.get(id)?.react(text); },
    leave,
    update(t: number, dt: number, local: Pose) {
      for (const entry of players.values()) entry.update(t, dt, local);
    },
    dispose() {
      for (const id of players.keys()) leave(id);
    },
  };
}
