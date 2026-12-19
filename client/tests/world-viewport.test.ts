import assert from "node:assert/strict";
import test from "node:test";
import { AutoResolution } from "../lib/world/viewport";

test("a single hitch leaves the auto buffer sharp", () => {
  const quality = new AutoResolution(1.6);
  assert.equal(quality.sample(25, 0.35), 1.6);
  assert.equal(quality.sample(60, 0), 1.6);
  assert.equal(quality.sample(40, 0.25), 1.6);
});

test("a frame cap recovers the trial reduction and stops repeated cuts", () => {
  const quality = new AutoResolution(1.6);
  quality.sample(30, 1);
  assert.ok(Math.abs(quality.sample(30, 1) - 1.4) < 1e-6);
  for (let i = 0; i < 30; i++) quality.sample(30, 1);
  assert.equal(quality.scale, 1.6);
});

test("sustained pressure reduces work and stable frames restore detail", () => {
  const quality = new AutoResolution(1.6);
  for (const fps of [22, 22, 28, 28, 36, 36, 44, 44]) quality.sample(fps, 0.2);
  assert.ok(Math.abs(quality.scale - 1) < 1e-6);
  for (let i = 0; i < 30; i++) quality.sample(60, 0);
  assert.equal(quality.scale, 1.6);
  const low = new AutoResolution(0.9);
  for (let i = 0; i < 10; i++) low.sample(30, 0.9);
  assert.equal(low.scale, 0.9);
});
