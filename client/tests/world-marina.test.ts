import { Scene, Mesh, InstancedMesh } from "three";
import { markers } from "../lib/world/collectibles";
import assert from "node:assert/strict";
import test from "node:test";
import {
  boatCircuit,
  boatStartingLine,
  displayTime,
  TimeTrial,
  souvenirs,
  starStart,
} from "../lib/world/activities";
import { distance } from "../lib/world/layout";
import { openWater } from "../lib/world/geography";
import { idle, Motion, wrap } from "../lib/world/motion";

test("a boat can steer through all harbour gates in order without hitting land", () => {
  const motion = new Motion(boatStartingLine, []);
  const trial = new TimeTrial("boat");
  const step = 1 / 120;
  while (!trial.finished && trial.elapsed < 60) {
    const target = boatCircuit[trial.index];
    const { x, z, yaw } = motion.pose;
    const error = wrap(Math.atan2(target.x - x, target.z - z) - yaw);
    const right = Math.max(-1, Math.min(1, -3 * error));
    motion.step({ ...idle, forward: 1, right }, step, false, false);
    assert.ok(openWater(motion.pose.x, motion.pose.z));
    trial.tick(motion.pose, step);
  }
  assert.equal(trial.index, boatCircuit.length);
  const elapsed = trial.elapsed;
  trial.tick(motion.pose, 1);
  assert.equal(trial.elapsed, elapsed);
});

test("circuit times roll over into whole minutes when rounded", () => {
  assert.equal(displayTime(59.996), "1:00.00");
  assert.equal(displayTime(119.99), "1:59.99");
});

test("star travel leaves enough distance for the player to approach every collectible", () => {
  for (const target of souvenirs) {
    const start = starStart(target, []);
    const motion = new Motion(start, []);
    assert.ok(distance(motion.pose, target) >= 3.8, target.name);
    for (let tick = 0; tick < 500 && distance(motion.pose, target) > 1.7; tick++)
      motion.step({ ...idle, forward: 1 }, 1 / 120, false, false);
    assert.ok(distance(motion.pose, target) <= 1.7, target.name);
  }
});

test("the current and next gates are visible until the last turn and disappear on finish", () => {
  const scene = new Scene();
  const items = markers(scene);
  const trial = new TimeTrial("boat");
  function gates() {
    const visible: Mesh[] = [];
    scene.traverseVisible((item) => {
      if (item instanceof Mesh && !(item instanceof InstancedMesh)) visible.push(item);
    });
    return visible;
  }
  for (const [index, point] of boatCircuit.entries()) {
    items.update(trial.elapsed, [], trial);
    const [first, next] = gates();
    assert.equal(first.position.x, point.x);
    assert.equal(first.position.z, point.z);
    assert.equal(next?.position.x, boatCircuit[index + 1]?.x);
    trial.tick({ ...boatStartingLine, ...point }, 3);
  }
  items.update(trial.elapsed, [1, 4], null);
  assert.equal(gates().length, 0);
  items.dispose();
  assert.equal(scene.children.length, 0);
});
