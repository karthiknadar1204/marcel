import assert from "node:assert/strict";
import test from "node:test";
import { boardEntrance, hallEntrance, nearAward } from "../lib/world/awards";
import { boardZ, boundaries, hallZ } from "../lib/world/honours";
import { arrival, lots, spawn } from "../lib/world/layout";
import { Motion, idle } from "../lib/world/motion";

test("the Hall of Fame accepts visitors, protects its trophy and leaves an exit", () => {
  const walker = new Motion({ ...spawn, ...hallEntrance }, boundaries());
  assert.equal(nearAward(walker.pose), "hall");
  for (let i = 0; i < 360; i++) walker.step({ ...idle, forward: 1 }, 1 / 120, false, false);
  assert.ok(walker.pose.z > hallZ && walker.pose.z < hallZ + 0.4);
  for (let i = 0; i < 360; i++) walker.step({ ...idle, forward: -1 }, 1 / 120, false, false);
  assert.equal(nearAward(walker.pose), null);
  assert.ok(walker.pose.z > hallEntrance.z);
});

test("the weekly display keeps both traffic lanes open and the award entrances clear of studios", () => {
  const barriers = boundaries();
  assert.equal(nearAward(boardEntrance), "board");
  assert.equal(nearAward(spawn), null);
  for (const x of [-2.1, 2.1]) {
    const car = new Motion({ ...spawn, ...boardEntrance, x, mode: "car" }, barriers);
    for (let i = 0; i < 300; i++) car.step({ ...idle, forward: 1 }, 1 / 120, false, false);
    assert.ok(car.pose.z < boardZ - 4);
  }
  for (const lot of lots) {
    const studio = arrival(lot.slot);
    assert.deepEqual(new Motion(studio, barriers).pose, studio);
    assert.equal(nearAward(studio), null);
  }
});
