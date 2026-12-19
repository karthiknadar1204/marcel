import assert from "node:assert/strict";
import test from "node:test";
import { arrival, lots, spawn } from "../lib/world/layout";
import { regionalHeight } from "../lib/world/region";
import { createWake } from "../lib/world/actors/wake";
import { atSea, onLand } from "../lib/world/geography";
import { Motion, idle, wrap } from "../lib/world/motion";

const walk = { ...idle, forward: 1 };
function move(motion: Motion, input: typeof walk, seconds: number) {
  for (let i = 0; i < Math.round(seconds * 120); i++) motion.step(input, 1 / 120, false, false);
}

test("walking and strafing follow the camera and slide around obstacles", () => {
  const motion = new Motion(spawn, [{ x: 0, z: 0, w: 6, d: 6 }]);
  move(motion, walk, 3);
  assert.ok(motion.pose.z >= 3.34 && motion.pose.z < 3.4);
  move(motion, { ...walk, right: 1 }, 2);
  assert.ok(motion.pose.x > 4 && motion.pose.z < 2);
});

test("every studio has a reachable entrance in every district", () => {
  for (const district of [0, 3, 98])
    for (const lot of lots) {
      const start = arrival(lot.slot + district * lots.length);
      const motion = new Motion(start, []);
      assert.deepEqual(motion.pose, start);
      assert.equal(start.district, district);
      move(motion, walk, 2);
      const gap = Math.abs(motion.pose.z - lot.z);
      assert.ok(gap > 5.33 && gap < 5.5);
    }
});

test("jump lands, gestures cancel on move and a skate ride accelerates", () => {
  const motion = new Motion(spawn, []);
  motion.act("wave");
  move(motion, { ...walk, jump: true }, 0.25);
  assert.ok(motion.pose.y > 0.8);
  assert.equal(motion.pose.emote, "");
  move(motion, idle, 1);
  assert.equal(motion.pose.y, 0);
  motion.change("skate");
  move(motion, { ...walk, boost: true }, 1);
  assert.ok(motion.pose.speed > 12);
});

test("a car crosses the shoreline, boats stay at sea, disembarking returns to shore", () => {
  const motion = new Motion({ ...spawn, x: 55 }, []);
  motion.change("car");
  move(motion, { ...walk, boost: true }, 5);
  assert.ok(motion.pose.z < -80 && atSea(motion.pose));
  assert.ok(motion.pose.y < -0.35);
  motion.change("boat");
  move(motion, walk, 11);
  assert.ok(motion.pose.x <= 112 && motion.pose.x > 111 && motion.pose.z >= 72);
  motion.change("walk");
  assert.equal(motion.pose.z, 65);
  assert.equal(motion.pose.y, 0);
});

test("movement in a studio follows the camera, respects the walls and avoids furniture on restore", () => {
  const motion = new Motion(spawn, []);
  motion.room = [{ x: 0, z: 0, w: 2, d: 2 }];
  motion.teleport({ ...spawn, room: "studio-a", x: 0, z: 0, yaw: 0 });
  assert.ok(Math.max(Math.abs(motion.pose.z), Math.abs(motion.pose.x)) >= 1.32);
  assert.equal(motion.heading, Math.PI);
  motion.change("car");
  assert.equal(motion.pose.mode, "walk");
  move(motion, walk, 3);
  assert.ok(motion.pose.z >= 1.32);
  move(motion, { ...idle, right: 1 }, 4);
  move(motion, walk, 6);
  assert.ok(motion.pose.x > 5.45 && motion.pose.x <= 5.55);
  assert.ok(motion.pose.z >= -4.18 && motion.pose.z < -4);
  assert.equal(motion.pose.room, "studio-a");
  motion.room = null;
  motion.teleport({ ...spawn, ...{ name: "Fountain Square" } });
  assert.deepEqual(motion.pose, spawn);
});

test("gliders take off before accelerating, clear roofs and land safely from the sea", () => {
  const motion = new Motion(spawn, []);
  motion.change("glide");
  move(motion, walk, 0.3);
  assert.ok(motion.pose.y > 0 && motion.pose.y < 17);
  assert.equal(motion.pose.z, spawn.z);
  move(motion, { ...walk, boost: true }, 7);
  assert.ok(motion.pose.y > 36 && motion.pose.y <= 42);
  assert.ok(motion.pose.z < -138 && motion.pose.z > -205);
  motion.teleport({ ...motion.pose });
  assert.ok(motion.pose.y > 36);
  motion.change("walk");
  assert.equal(motion.pose.y, regionalHeight(motion.pose.x, motion.pose.z));
  assert.ok(onLand(motion.pose.x, motion.pose.z, 0.34));
});

test("turns preserve momentum and stopping on a wall lets the player slide sideways", () => {
  const motion = new Motion(spawn, [{ x: 0, z: 0, w: 20, d: 6 }]);
  move(motion, walk, 1);
  const { x, z } = motion.pose;
  move(motion, { ...idle, right: 1 }, 1 / 120);
  assert.ok(motion.pose.z < z);
  assert.ok(motion.pose.x > x && motion.pose.x < x + 0.02);
  move(motion, walk, 2);
  assert.equal(motion.pose.speed, 0);
  const stopped = motion.pose.z;
  move(motion, { ...walk, right: 1 }, 1);
  assert.ok(motion.pose.x > 2.7);
  assert.ok(Math.abs(motion.pose.z - stopped) < 0.01);
});

test("a skateboard coasts when released, brakes on demand and holds speed through a backflip", () => {
  const motion = new Motion({ ...spawn, x: 55, mode: "skate" }, []);
  move(motion, walk, 1);
  move(motion, idle, 0.12);
  assert.ok(motion.pose.speed > 6);
  move(motion, { ...idle, brake: true }, 0.5);
  assert.equal(motion.pose.speed, 0);
  move(motion, walk, 1);
  move(motion, { ...walk, jump: true }, 1 / 120);
  move(motion, { ...walk, jump: true, forward: -1 }, 1 / 120);
  move(motion, idle, 0.35);
  assert.ok((motion.pose.pitch ?? 0) < -2);
  assert.ok(motion.pose.speed > 5);
  move(motion, idle, 0.65);
  assert.equal(motion.stunts.landed?.name, "Backflip");
  assert.equal(motion.pose.y, 0);
});

test("the steering wheel eases into a turn and centres after a ride change", () => {
  const motion = new Motion({ ...spawn, x: 55, mode: "car" }, []);
  move(motion, walk, 0.7);
  const initial = motion.pose.yaw;
  move(motion, { ...walk, right: 1 }, 1 / 120);
  const first = initial - motion.pose.yaw;
  assert.ok(first > 0 && first < 0.005);
  move(motion, { ...walk, right: 1 }, 0.18);
  assert.ok(initial - motion.pose.yaw > 0.18);
  motion.change("walk");
  motion.change("car");
  const exitHeading = motion.pose.yaw;
  move(motion, walk, 0.5);
  assert.ok(Math.abs(exitHeading - motion.pose.yaw) < 1e-6);
});

test("a ground click walks around the fountain while the camera can still orbit", () => {
  const fountain = [{ x: 0, z: 0, w: 5.93, d: 3.37 }, { x: 0, z: 0, w: 3.37, d: 5.93 }];
  const m = new Motion(spawn, fountain);
  const target = { x: 0, z: -11 };
  assert.ok(m.walkTo(target));
  assert.deepEqual(m.destination, target);
  let side = 0;
  for (let i = 0; i < 960; i++) {
    m.heading += 0.01;
    m.step(idle, 1 / 120, true, false);
    side = Math.max(side, Math.abs(m.pose.x));
    for (const b of fountain) assert.ok(Math.abs(m.pose.x) > b.w / 2 || Math.abs(m.pose.z) > b.d / 2);
  }
  assert.ok(side > 3.3);
  assert.ok(Math.hypot(m.pose.x - target.x, m.pose.z - target.z) < 0.17);
  assert.equal(m.destination, null);
  assert.equal(m.pose.speed, 0);
});

test("a ground click avoids studios and parked vehicles, rejects sea and yields to the player", () => {
  const m = new Motion(spawn, []);
  m.traffic = (x, z, radius) => Math.abs(x) < 0.91 + radius && Math.abs(z) < 1.82 + radius;
  assert.equal(m.walkTo({ x: 0, z: 0 }), false);
  assert.equal(m.walkTo({ x: 10, z: -21 }), false);
  assert.equal(m.walkTo({ x: 0, z: 76 }), false);
  assert.equal(m.walkTo({ x: 0, z: NaN }), false);
  assert.ok(m.walkTo({ x: 0, z: -6 }));
  move(m, idle, 5);
  assert.ok(Math.hypot(m.pose.x, m.pose.z + 6) < 0.17);
  assert.ok(m.walkTo(spawn));
  move(m, walk, 0.15);
  assert.equal(m.destination, null);
  assert.ok(m.walkTo(spawn));
  m.teleport(spawn);
  assert.equal(m.destination, null);
  m.change("car");
  assert.equal(m.walkTo(spawn), false);
});

test("a street car sails across the channel, restores offshore, and retracts its wake on the next island", () => {
  const m = new Motion({ ...spawn, mode: "car", x: 62, z: 0, yaw: Math.PI / 2, carColor: "#ffad29" }, []);
  const wake = createWake();
  move(m, walk, 2);
  assert.ok(atSea(m.pose));
  const saved = new Motion(m.pose, []);
  assert.equal(saved.pose.x, m.pose.x);
  assert.ok(saved.pose.y < -0.28);
  for (let i = 0; i < 12; i++) {
    saved.step(walk, 1 / 60, false, false);
    wake.update(saved.pose, saved.time, 0);
  }
  assert.ok(wake.mesh.visible);
  assert.ok(Array.from(wake.mesh.geometry.attributes.position.array).every(Number.isFinite));
  move(saved, walk, 3.5);
  assert.ok(saved.pose.x > 114 && !atSea(saved.pose));
  wake.clear();
  assert.equal(wake.mesh.visible, false);
  assert.equal(saved.pose.y, 0);
  wake.dispose();
});

test("dismount and recovery return to the nearest coast even far from the main island", () => {
  const car = { ...spawn, x: 223, z: 380, district: 6, mode: "car" as const, carColor: "#ffad29" };
  const m = new Motion(car, []);
  m.dismount();
  assert.equal(m.pose.mode, "walk");
  assert.ok(onLand(m.pose.x, m.pose.z, 0.34));
  assert.ok(m.pose.x > 180 && m.pose.x < 196 && m.pose.z === 380);
  assert.equal(m.pose.district, 6);
  const restored = new Motion(car, []);
  restored.recover();
  assert.ok(onLand(restored.pose.x, restored.pose.z, 1.5));
  assert.equal(restored.pose.district, 6);
  assert.equal(restored.pose.carColor, car.carColor);
  assert.ok(Math.sin(restored.pose.yaw) < -0.9);
  assert.equal(restored.pose.mode, "car");
});

test("recovery rewinds a collision, clears the jump and never moves an on-foot player", () => {
  const m = new Motion({ ...spawn, mode: "car", z: 16 }, [{ x: 0, z: 0, w: 5, d: 5 }]);
  move(m, walk, 2);
  const hit = m.pose.z;
  move(m, { ...walk, jump: true }, 0.05);
  assert.ok(m.stunts.flying);
  m.recover();
  assert.ok(m.pose.z > hit + 3);
  assert.equal(m.pose.speed, 0);
  assert.equal(m.pose.y, 0);
  assert.equal(m.stunts.flying, false);
  m.dismount();
  const foot = { ...m.pose };
  m.recover();
  assert.deepEqual(m.pose, foot);
});

test("a shore exit considers both islands and recovery avoids checkpoints on the far side of a channel", () => {
  const offshore = new Motion({ ...spawn, mode: "car", x: 90, z: 140 }, []);
  offshore.dismount();
  assert.ok(offshore.pose.x > 114 && offshore.pose.z < 91);

  const crossing = new Motion({ ...spawn, mode: "car", x: 62, z: 0, yaw: Math.PI / 2 }, []);
  for (let i = 0; i < 600 && crossing.pose.x < 118; i++) crossing.step(walk, 1 / 120, false, false);
  assert.ok(crossing.pose.x >= 118);
  crossing.recover();
  assert.ok(crossing.pose.x > 114 && !atSea(crossing.pose));
});

test("free camera and manual orbit hold the bearing, follow smoothly catches up to each vehicle", () => {
  for (const mode of ["car", "boat", "surf", "glide", "helicopter", "plane"] as const) {
    const motion = new Motion(spawn, []);
    motion.change(mode);
    const start = motion.pose.yaw;
    const bearing = wrap(start - 2.8);
    motion.heading = bearing;
    motion.followCamera = false;
    move(motion, idle, 0.5);
    assert.equal(motion.heading, bearing);
    motion.followCamera = true;
    motion.step(idle, 1 / 120, true, false);
    assert.equal(motion.heading, bearing);
    motion.step(idle, 1 / 120, false, false);
    assert.ok(motion.heading > bearing && motion.heading <= bearing + 0.031);
    move(motion, idle, 2);
    assert.ok(Math.abs(wrap(motion.heading - start)) < 0.001);
  }
});

test("following a click route turns toward the destination without changing the arrival point", () => {
  for (const follow of [true, false]) {
    const m = new Motion(spawn, []);
    m.followCamera = follow;
    const goal = { x: 8, z: 9 };
    assert.ok(m.walkTo(goal));
    move(m, idle, 3);
    assert.equal(m.destination, null);
    assert.ok(Math.hypot(m.pose.x - goal.x, m.pose.z - goal.z) < 0.17);
    assert.ok(Math.abs(m.heading - (follow ? Math.PI / 2 : spawn.yaw)) < 0.01);
  }
});

test("an about-face caps body rotation while the player can immediately reverse course", () => {
  const m = new Motion(spawn, []);
  move(m, walk, 0.5);
  const initial = m.pose.z;
  for (let frame = 0; frame < 40; frame++) {
    const from = m.pose.yaw;
    m.step({ ...walk, forward: -1 }, 1 / 120, false, false);
    assert.ok(Math.abs(wrap(m.pose.yaw - from)) <= 15 / 120 + 1e-6);
    if (frame === 12) assert.ok(m.pose.z > initial);
  }
  assert.ok(Math.abs(m.pose.yaw) < 0.02);
});
