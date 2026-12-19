import assert from "node:assert/strict";
import test from "node:test";
import { Box3, Group, InstancedMesh } from "three";
import { locationName } from "../lib/world/activities";
import { boundaries } from "../lib/world/honours";
import { fountain } from "../lib/world/city/fountain";
import { Ground } from "../lib/world/city/ground";
import { promenade } from "../lib/world/city/promenade";
import { buildAvenue } from "../lib/world/city/avenues";
import { Batch, Shapes } from "../lib/world/city/shapes";
import { nearSlot } from "../lib/world/engine";
import { arrival, buildings, landmarkAt, landmarks, lots, neighbourhoodAt, neighbourhoods, spawn } from "../lib/world/layout";
import { Motion, idle } from "../lib/world/motion";
import type { Obstacle } from "../lib/world/types";
import { areaForSlot } from "../lib/world/weekly";

const obstacles: Obstacle[] = [];
for (const area of neighbourhoods) buildAvenue(area, new Batch(), obstacles);

function advance(motion: Motion, seconds: number) {
  const input = { ...idle, forward: 1 };
  for (let i = 0; i < 120 * seconds; i++) motion.step(input, 1 / 120, false, false);
}

test("every weekly plot opens onto its own neighbourhood with a clear path to the studio door", () => {
  for (const lot of lots) {
    const start = arrival(lot.slot);
    const motion = new Motion(start, obstacles);
    assert.deepEqual(motion.pose, start);
    assert.equal(neighbourhoodAt(start.x, start.z), areaForSlot(lot.slot));
    assert.equal(locationName(start), areaForSlot(lot.slot).name);
    assert.equal(nearSlot(motion.pose), lot.slot);
    advance(motion, 1);
    assert.equal(nearSlot(motion.pose), lot.slot);
    assert.ok(Math.abs(motion.pose.z - lot.z) <= 5.48, "Blocked entrance at slot " + lot.slot);
  }
});

test("every neighbourhood has a clear arrival and boulevard gates allow traffic in both directions", () => {
  for (const area of neighbourhoods) {
    const visitor = new Motion({ ...spawn, ...area }, obstacles);
    assert.equal(visitor.pose.x, area.x);
    assert.equal(visitor.pose.z, area.z);
    assert.equal(locationName(visitor.pose), area.name);
    if (area.id === "creative") {
      advance(visitor, 2.5);
      assert.ok(visitor.pose.z < -9);
      continue;
    }
    for (const side of [-1, 1]) {
      const x = area.x - 75 * side;
      const z = area.z + 2.1 * side;
      const car = new Motion({ ...spawn, mode: "car", x, z, yaw: (side * Math.PI) / 2 }, obstacles);
      advance(car, 8);
      assert.ok((car.pose.x - area.x) * side > 75, area.name);
    }
  }
});

test("Discovery Pavilion has a free entrance and every corner sculpture clears the project lots", () => {
  const pavilion = landmarks.find((item) => item.panel === "discover");
  assert.ok(pavilion);
  const start = { ...spawn, x: pavilion.x, z: pavilion.z + pavilion.dir * 8.5 };
  assert.deepEqual(new Motion(start, obstacles).pose, start);
  assert.equal(landmarkAt(start), pavilion);
  const sculptures = obstacles.filter((b) => (b.height ?? 0) >= 9);
  assert.equal(sculptures.length, 4);
  for (const s of sculptures) {
    for (const b of buildings) {
      assert.ok(Math.abs(b.x - s.x) >= (b.w + s.w) / 2 || Math.abs(b.z - s.z) >= (b.d + s.d) / 2);
    }
  }
});

test("each district keeps its gates, lighting, trees and sculpture in one static batch", () => {
  for (const area of neighbourhoods) {
    const shapes = new Shapes();
    const batch = new Batch();
    const group = new Group();
    buildAvenue(area, batch, []);
    batch.finish(shapes, group);
    assert.ok(group.children.length > 0 && group.children.length <= 7);
    for (const mesh of group.children) assert.ok(mesh instanceof InstancedMesh);
    const bounds = new Box3().setFromObject(group);
    assert.ok(bounds.min.x > area.x - 80 && bounds.max.x < area.x + 80);
    assert.ok(bounds.min.z > area.z - 22 && bounds.max.z < area.z + 22);
    shapes.dispose();
  }
});

test("all 100 studio arrivals can be reached on foot from their neighbourhood without a map jump", () => {
  const streets = [...obstacles, ...boundaries()];
  const group = new Group();
  const shapes = new Shapes();
  const ground = new Ground("Port Marcel", []);
  const plaza = fountain(group, shapes, ground, streets);
  promenade(group, shapes, ground, streets);
  for (const { slot } of lots) {
    const m = new Motion({ ...spawn, ...areaForSlot(slot) }, streets);
    const goal = arrival(slot);
    assert.ok(m.walkTo(goal), "No route to slot " + slot);
    for (let i = 0; i < 60 * 30 && m.destination; i++) m.step(idle, 1 / 60, false, false);
    assert.equal(m.destination, null);
    assert.ok(Math.hypot(m.pose.x - goal.x, m.pose.z - goal.z) < 0.17, "Missed slot " + slot);
  }
  plaza.dispose();
  shapes.dispose();
  ground.dispose();
});
