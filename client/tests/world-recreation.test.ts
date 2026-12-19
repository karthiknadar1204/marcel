import assert from "node:assert/strict";
import test from "node:test";
import { TimeTrial, skyCircuit } from "../lib/world/activities";
import { idle, Motion, wrap, type Input } from "../lib/world/motion";
import { helicopterStart, onLand, openWater, runwayStart, stuntStart, surfStart } from "../lib/world/geography";
import { spawn } from "../lib/world/layout";
import { restingPose } from "../lib/world/progress";
import { rampHeight, ramps, swell } from "../lib/world/stunts";
import { poseSchema } from "../lib/world/types";

const forward = { ...idle, forward: 1 };
const step = 1 / 120;
function advance(m: Motion, input: Input, seconds: number) {
  for (let i = 0; i < Math.round(seconds / step); i++) m.step(input, step, false, false);
}

test("braking on the airport bridge and leaving a car preserve the district and position", () => {
  const m = new Motion({ ...spawn, x: 61, z: 31, yaw: Math.PI / 2, mode: "car", district: 2 }, []);
  advance(m, forward, 2.2);
  assert.ok(m.pose.x > 75 && m.pose.x < 110);
  assert.equal(openWater(m.pose.x, m.pose.z), false);
  advance(m, { ...forward, brake: true }, 0.8);
  const { x, z, speed } = m.pose;
  assert.equal(speed, 0);
  advance(m, forward, 0.25);
  m.change("walk");
  assert.equal(m.pose.mode, "walk");
  assert.equal(m.pose.speed, 0);
  assert.ok(m.pose.x > x && m.pose.x - x < 1);
  assert.equal(m.pose.z, z);
  assert.equal(m.pose.district, 2);
  advance(m, forward, 10);
  assert.ok(m.pose.x > 114);
});

test("aircraft take off, bank, cruise within bounds and switch to a glider at safe altitude", () => {
  for (const start of [runwayStart, helicopterStart]) {
    const m = new Motion(start, []);
    advance(m, forward, 1);
    if (start.mode === "plane") assert.equal(m.pose.y, 0);
    advance(m, { ...forward, right: 1, lift: 1 }, 3.2);
    assert.ok(Math.abs(m.pose.roll ?? 0) > 0.2);
    assert.ok(m.pose.y > 34);
    const restored = new Motion(restingPose(m.pose), []);
    assert.equal(restored.pose.y, m.pose.y);
    assert.equal(restored.pose.roll, undefined);
    for (let i = 0; i < 400; i++) {
      advance(restored, { ...forward, boost: true, lift: 1 }, 0.25);
      poseSchema.parse(restored.pose);
    }
    assert.ok(restored.pose.y > 65);
    restored.change("glide");
    assert.ok(restored.pose.y <= 64);
    restored.change("walk");
    assert.ok(onLand(restored.pose.x, restored.pose.z, 0.34));
    assert.equal(restored.pose.y, 0);
  }
});

test("a helicopter can hover, set down on the helipad, and lift off again", () => {
  const m = new Motion(helicopterStart, []);
  advance(m, { ...idle, lift: 1 }, 0.3);
  advance(m, idle, 6);
  const { x, y, z } = m.pose;
  assert.ok(y > 32);
  advance(m, idle, 2);
  assert.ok(Math.abs(m.pose.y - y) < 0.1);
  advance(m, { ...idle, lift: -1 }, 6);
  assert.equal(m.pose.y, 0);
  assert.equal(m.pose.x, x);
  assert.equal(m.pose.z, z);
  advance(m, forward, 2);
  assert.ok(m.pose.y > 15 && m.pose.x < x);
});

test("a plane can land on the runway and relaunch facing the longer stretch", () => {
  const m = new Motion(runwayStart, []);
  advance(m, forward, 2.9);
  assert.ok(m.pose.y > 15);
  advance(m, { ...idle, brake: true, lift: -1 }, 4.5);
  assert.equal(m.pose.y, 0);
  assert.equal(m.pose.speed, 0);
  const z = m.pose.z;
  advance(m, forward, 2.2);
  assert.ok(m.pose.y > 10 && Math.abs(m.pose.z) < Math.abs(z));
});

test("the nine sky gates can all be flown in order with normal stick inputs", () => {
  const m = new Motion(runwayStart, []);
  const race = new TimeTrial(true);
  while (!race.finished && race.elapsed < 60) {
    const target = skyCircuit[race.index];
    const { x, z, yaw } = m.pose;
    const error = wrap(Math.atan2(target.x - x, target.z - z) - yaw);
    advance(
      m,
      { ...idle, forward: race.index === 0 ? 1 : 0, right: -Math.sign(error) * Math.min(Math.abs(error) * 4, 1) },
      step,
    );
    race.tick(m.pose, step);
  }
  assert.equal(race.index, skyCircuit.length);
  assert.ok(race.finished);
});

test("every ramp launches a skateboard or car and scores a completed midair trick", () => {
  for (const { x, z, height } of ramps) {
    assert.equal(rampHeight(x, z), height);
    for (const mode of ["skate", "car"] as const) {
      const m = new Motion({ ...stuntStart, x, mode }, []);
      for (let i = 0; i < 600 && !m.stunts.flying; i++) advance(m, forward, step);
      assert.ok(m.stunts.flying);
      assert.ok(m.pose.y >= height - 0.07);
      advance(m, { ...forward, jump: true, right: mode === "car" ? 1 : 0 }, step);
      advance(m, forward, 0.32);
      const rotation = mode === "car" ? m.pose.roll : m.pose.pitch;
      assert.ok(Math.abs(rotation ?? 0) > 2);
      advance(m, forward, 1.6);
      assert.ok(!m.stunts.flying);
      assert.equal(m.stunts.landed?.name, mode === "car" ? "Barrel roll" : "Front flip");
      assert.ok((m.stunts.landed?.score ?? 0) > 350);
    }
  }
});

test("a surfer follows the wave, carves, flips and returns to land", () => {
  const m = new Motion(surfStart, []);
  advance(m, forward, 1);
  assert.equal(m.pose.y, swell(m.pose.x, m.pose.z, m.time));
  advance(m, { ...forward, right: 1 }, 0.15);
  assert.ok(m.pose.yaw < surfStart.yaw);
  advance(m, { ...forward, jump: true }, step);
  advance(m, forward, 0.27);
  advance(m, { ...forward, jump: true }, step);
  advance(m, forward, 1);
  assert.equal(m.stunts.landed?.name, "Front flip");
  assert.ok(openWater(m.pose.x, m.pose.z));
  m.change("walk");
  assert.ok(onLand(m.pose.x, m.pose.z, 0.34));
  assert.equal(m.pose.speed, 0);
});

test("a boosted aerial turn combines a roll and flip with a controlled landing on roads and waves", () => {
  for (const mode of ["skate", "car", "surf"] as const) {
    for (const right of [-1, 1]) {
      const m = new Motion(mode === "surf" ? surfStart : { ...spawn, mode, x: 52 }, []);
      advance(m, forward, 0.35);
      advance(m, { ...forward, jump: true }, step);
      advance(m, { ...forward, right, boost: true, jump: true }, step);
      advance(m, forward, 0.33);
      assert.ok((m.pose.pitch ?? 0) > 2);
      assert.ok((m.pose.roll ?? 0) * right > 2);
      for (let i = 0; i < 180 && m.stunts.flying; i++) {
        advance(m, forward, step);
        poseSchema.parse(m.pose);
      }
      assert.equal(m.stunts.landed?.name, "Corkscrew");
      assert.equal(m.pose.pitch, 0);
      assert.equal(m.pose.roll, 0);
    }
  }
});
