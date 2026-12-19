import { Group, PerspectiveCamera } from "three";
import assert from "node:assert/strict";
import test from "node:test";
import { ViewTransition } from "../lib/world/transition";

test("a doorway keeps the avatar in world space while the camera settles", () => {
  for (const angle of [0, Math.PI]) {
    const move = new ViewTransition();
    const actor = new Group();
    const room = new Group();
    room.position.set(10, 0, 12);
    room.rotation.y = angle;
    room.scale.setScalar(0.818);
    const from = new PerspectiveCamera(30);
    from.position.set(10, 17, 28);
    const to = new PerspectiveCamera(44);
    to.position.set(10, 6, 22);
    actor.position.set(10, 0, 12 + Math.cos(angle) * 5);
    const before = actor.position.clone();
    move.begin(from, actor);
    room.add(actor);
    actor.position.set(0, 0, 3.8);
    assert.equal(move.update(to, actor, 0).fov, 30);
    assert.ok(actor.getWorldPosition(actor.position.clone()).distanceTo(before) < 0.0001);
    actor.position.set(0, 0, 3.8);
    const middle = move.update(to, actor, 0.27);
    assert.ok(Math.abs(middle.fov - 37) < 0.001);
    actor.position.set(0, 0, 3.8);
    move.update(to, actor, 0.28);
    assert.equal(actor.position.z, 3.8);
    assert.equal(move.update(to, actor, 0.01), to);
  }
});

test("long trips and interrupted transitions release their camera", () => {
  const move = new ViewTransition();
  const actor = new Group();
  const camera = new PerspectiveCamera();
  move.begin(camera, actor);
  actor.position.set(100, 0, 0);
  assert.equal(move.update(camera, actor, 0.01), camera);
  move.begin(camera, actor);
  move.cancel();
  assert.equal(move.update(camera, actor, 0.01), camera);
});
