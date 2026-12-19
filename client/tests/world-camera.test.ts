import assert from "node:assert/strict";
import test from "node:test";
import { Vector3 } from "three";
import { ChaseCamera } from "../lib/world/camera";
import { arrival, lots, spawn } from "../lib/world/layout";
import { Motion, idle } from "../lib/world/motion";
import { runwayStart } from "../lib/world/geography";

const neutral = { pitch: 0.37, zoom: 1 };
const tick = 1 / 60;

function frame(motion: Motion, camera: ChaseCamera, count: number) {
  for (let i = 0; i < count; i++) camera.follow(motion, neutral, tick);
  camera.lens.updateMatrixWorld();
}

test("the isometric view includes the player and both studio signs on phone and desktop", () => {
  const motion = new Motion(spawn, []);
  for (const aspect of [390 / 844, 1390 / 835]) {
    const camera = new ChaseCamera();
    camera.setMode("isometric");
    const { lens } = camera;
    lens.aspect = aspect;
    lens.updateProjectionMatrix();
    camera.follow(motion, { pitch: 0.265, zoom: 1 }, tick);
    lens.updateMatrixWorld();
    assert.equal(camera.mode, "isometric");
    const player = new Vector3(spawn.x, 1, spawn.z).project(lens);
    assert.ok(Math.abs(player.x) < 0.001 && player.y > -0.54 && player.y < -0.1);
    for (const studio of lots.filter((lot) => Math.abs(lot.x) === 10 && lot.z === -21)) {
      const sign = new Vector3(studio.x, 4, studio.z + 5).project(lens);
      assert.ok(Math.abs(sign.x) < 0.9 && Math.abs(sign.y) < 0.8 && sign.z < 1);
    }
  }
});

test("orbit, wheel zoom and perspective changes interpolate without shifting the movement axis", () => {
  const motion = new Motion(arrival(40), []);
  const camera = new ChaseCamera();
  camera.setMode("isometric");
  const player = new Vector3(motion.pose.x, 1, motion.pose.z);
  const distance = () => camera.lens.position.distanceTo(player);
  frame(motion, camera, 1);
  const start = distance();
  camera.follow(motion, { ...neutral, zoom: 0.65 }, tick);
  assert.ok(distance() < start && distance() > 0.65 * start);
  camera.setMode("chase");
  frame(motion, camera, 1);
  assert.ok(distance() > 0.6 * start);
  frame(motion, camera, 60);
  assert.ok(distance() < 8);
  camera.first = true;
  frame(motion, camera, 1);
  assert.ok(!camera.hideActor && distance() > 3.5);
  frame(motion, camera, 60);
  assert.ok(camera.hideActor);
  assert.equal(camera.mode, "first");
  assert.ok(distance() < 0.7);
  camera.first = false;
  frame(motion, camera, 60);
  assert.equal(camera.mode, "chase");
  assert.ok(!camera.hideActor);
  motion.heading = Math.PI / 2;
  frame(motion, camera, 60);
  assert.ok(camera.lens.getWorldDirection(new Vector3()).x > 0.9);
  assert.equal(motion.pose.yaw, Math.PI);
  for (let i = 0; i < 60; i++) motion.step({ ...idle, forward: 1 }, tick, false, false);
  assert.ok(motion.pose.x > player.x + 3.5);
});

test("a roof behind the avatar lifts the view without zooming through the player", () => {
  const camera = new ChaseCamera();
  camera.setMode("isometric");
  const motion = new Motion(spawn, [{ x: 0, z: 18, w: 10, d: 8, height: 13 }]);
  frame(motion, camera, 1);
  const { position } = camera.lens;
  const slope = (position.y - 1) / (position.z - spawn.z);
  assert.ok(1 + slope * (14 - spawn.z) > 13);
  assert.ok(position.distanceTo(new Vector3(0, 1, spawn.z)) > 25);
});

test("at full speed the aircraft and the horizon both fit in the elevated flight view", () => {
  const motion = new Motion(runwayStart, []);
  const camera = new ChaseCamera();
  for (let i = 0; i < 360; i++) {
    motion.step({ ...idle, boost: true, forward: 1 }, tick, false, false);
    camera.follow(motion, neutral, tick);
  }
  const { x, y, z } = motion.pose;
  camera.lens.updateMatrixWorld();
  const plane = new Vector3(x, y, z).project(camera.lens);
  const horizon = new Vector3(x, y, z - 220).project(camera.lens);
  assert.ok(plane.y > -0.65 && plane.y < 0 && horizon.y > 0 && horizon.y < 1);
});

test("the camera eases around a tall roof as the player crosses its edge", () => {
  const camera = new ChaseCamera();
  camera.setMode("isometric");
  const motion = new Motion({ ...spawn, x: -10, z: 0 }, [{ x: 0, z: 7, w: 10, d: 8, height: 17 }]);
  frame(motion, camera, 1);
  const { position, quaternion } = camera.lens;
  const before = quaternion.clone();
  for (let i = 0; i < 300; i++) {
    before.copy(quaternion);
    motion.step({ ...idle, right: 1 }, tick, false, false);
    camera.follow(motion, neutral, tick);
    assert.ok(quaternion.angleTo(before) < Math.PI / 60);
    if (Math.abs(motion.pose.x) < 5) assert.ok(1 + ((position.y - 1) * 3) / position.z > 17);
  }
  assert.ok(motion.pose.x > 10 && position.z > 30);
});

test("a full speed drive past a tall building keeps the player visible at 30, 60 and 120 Hz", () => {
  for (const fps of [30, 60, 120]) {
    const camera = new ChaseCamera();
    camera.setMode("isometric");
    const m = new Motion({ ...spawn, x: -438, z: 96, mode: "car", yaw: Math.PI / 2 },
      [{ x: -336, z: 103, w: 10, d: 8, height: 17 }]);
    m.heading = Math.PI;
    let frames = 0;
    for (let i = 0; i < fps * 6; i++) {
      const before = camera.lens.quaternion.clone();
      for (let k = 0; k < 120 / fps; k++) m.step({ ...idle, forward: 1, boost: true }, 1 / 120, true, false);
      camera.follow(m, neutral, 1 / fps);
      if (Math.abs(m.pose.x + 336) < 21) assert.ok(before.angleTo(camera.lens.quaternion) < 4.2 / fps);
      if (Math.abs(m.pose.x + 336) > 5) continue;
      const { y, z } = camera.lens.position;
      assert.ok(1 + (3 * (y - 1)) / (z - 96) > 17);
      frames++;
    }
    assert.ok(frames > 5);
  }
});

test("a boat approaching a bridge brings the camera below the deck and lifts again on exit", () => {
  const camera = new ChaseCamera();
  camera.setMode("isometric");
  const m = new Motion({ ...spawn, mode: "boat", x: -127, z: -80, yaw: 0 }, []);
  let crossings = 0;
  for (let i = 0; i < 360; i++) {
    m.step({ ...idle, forward: 1, boost: true }, tick, false, false);
    camera.follow(m, { ...neutral, zoom: 2.4 }, tick);
    const { y, z } = camera.lens.position;
    if (y > 5.76) {
      const from = m.pose.y + 1;
      const entry = m.pose.z + ((5.76 - from) * (z - m.pose.z)) / (y - from);
      const exit = m.pose.z + ((Math.min(y, 7.66) - from) * (z - m.pose.z)) / (y - from);
      assert.ok(Math.min(entry, exit) > -25 || Math.max(entry, exit) < -37);
    }
    if (Math.abs(m.pose.z + 31) <= 6) {
      assert.ok(y < 5.76);
      crossings++;
    }
  }
  assert.ok(crossings > 20);
  assert.ok(m.pose.z > 0 && camera.lens.position.y > 10);
});

test("a fresh camera frames the avatar up close, keeping the shoes visible at maximum zoom", () => {
  const m = new Motion(spawn, []);
  for (const aspect of [390 / 844, 1470 / 779, 844 / 390]) {
    for (const zoom of [0.52, 1]) {
      const camera = new ChaseCamera();
      assert.equal(camera.mode, "chase");
      const { lens } = camera;
      lens.aspect = aspect;
      camera.follow(m, { pitch: 0.265, zoom }, tick);
      lens.updateMatrixWorld();
      const head = new Vector3(spawn.x, 1.98, spawn.z).project(lens);
      const foot = new Vector3(spawn.x, 0, spawn.z).project(lens);
      const fraction = (head.y - foot.y) / 2;
      assert.ok(head.y < 0.86 && foot.y > -0.9);
      assert.ok(fraction > (aspect < 1 ? 0.3 : 0.43));
      if (aspect < 1 || zoom < 1) continue;
      for (const sign of [-10, 10]) {
        const projected = new Vector3(sign, 4, -16).project(lens);
        assert.ok(Math.abs(projected.x) < 0.9 && Math.abs(projected.y) < 0.8);
      }
    }
  }
});

test("third person leads lateral travel without turning the movement axis or drifting in free view", () => {
  for (const follow of [true, false]) {
    const m = new Motion(spawn, []);
    const camera = new ChaseCamera();
    m.followCamera = follow;
    for (let i = 0; i < 60; i++) {
      m.step({ ...idle, right: 1 }, tick, false, false);
      frame(m, camera, 1);
    }
    const player = new Vector3(m.pose.x, 1, m.pose.z).project(camera.lens);
    assert.ok(follow ? player.x < -0.04 && player.x > -0.2 : Math.abs(player.x) < 0.001);
    assert.ok(m.pose.x > 4 && Math.abs(m.pose.z - spawn.z) < 0.001);
    assert.equal(m.heading, spawn.yaw);
    for (let i = 0; i < 60; i++) {
      m.step(idle, tick, false, false);
      frame(m, camera, 1);
    }
    assert.ok(Math.abs(new Vector3(m.pose.x, 1, m.pose.z).project(camera.lens).x) < 0.001);
  }
});
