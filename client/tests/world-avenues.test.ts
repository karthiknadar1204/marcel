import assert from "node:assert/strict";
import test from "node:test";
import { locationName } from "../lib/world/activities";
import { buildAvenue } from "../lib/world/city/avenues";
import { Batch } from "../lib/world/city/shapes";
import { nearSlot } from "../lib/world/engine";
import { arrival, lots, neighbourhoodAt, neighbourhoods, spawn } from "../lib/world/layout";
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
