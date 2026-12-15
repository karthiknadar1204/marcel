import assert from "node:assert/strict";
import test from "node:test";
import { Vector3 } from "three";
import { airspeed, drop, panels, route, seams, span, streamer, tourLength } from "../lib/world/towpath";
import { neighbourhoods } from "../lib/world/layout";
import { standings } from "../lib/world/weekly-display";
import type { Studio } from "../lib/world/types";

test("the aircraft visits all neighbourhoods, clears the skyline and maintains tow tension at the loop seam", () => {
  const locations = new Set<string>();
  const cloth = streamer();
  const plane = new Vector3();
  const previous = route(-2, new Vector3());
  const pole = new Vector3();
  const tip = new Vector3();
  const base = new Vector3();
  const samples = Math.ceil(tourLength / 2);
  for (let i = 0; i <= samples; i++) {
    const distance = (i * tourLength) / samples;
    route(distance, plane);
    cloth.update(distance, distance / airspeed);
    assert.ok(Math.abs(plane.distanceTo(previous) - 2) < 0.03);
    for (const { name, x, z } of neighbourhoods)
      if (Math.hypot(plane.x - x, plane.z - z) < 114) locations.add(name);
    if (plane.x < -190 && Math.abs(plane.z) < 160) assert.ok(plane.y > 56);
    assert.ok(Math.abs(drop - cloth.top.distanceTo(cloth.bottom)) < 1e-8);
    pole.copy(cloth.top).lerp(cloth.bottom, 0.5);
    assert.ok(Math.abs(plane.distanceTo(pole) - 16) < 1);
    let length = 0;
    for (let k = 0; k <= panels; k++) {
      tip.fromArray(cloth.positions, k * 3);
      base.fromArray(cloth.positions, (seams * (panels + 1) + k) * 3);
      assert.ok(Math.abs(tip.distanceTo(base) - drop) < 0.11);
      if (base.x < -190 && Math.abs(base.z) < 160) assert.ok(base.y > 54);
      if (k < panels) length += tip.distanceTo(base.fromArray(cloth.positions, 3 * k + 3));
    }
    assert.ok(Math.abs(length - span) < 2);
    previous.copy(plane);
  }
  assert.equal(locations.size, 5);
  assert.ok(plane.distanceTo(route(0, previous)) < 1e-8);
});

test("the ten highest ranked active studios drive the display without a zero-vote champion", () => {
  const base: Studio = {
    name: "Studio",
    slug: "one",
    slot: 0,
    url: "https://example.com",
    category: "creative",
    color: "#274469",
    description: "",
    visits: 0,
    clicks: 0,
    mine: false,
    hosted: false,
    projectId: null,
  };
  const entries = Array.from({ length: 13 }, (_, index) => ({
    ...base,
    slot: index,
    rank: 13 - index,
    votes: index + 1,
  }));
  const ignored: Studio[] = [
    { ...base, status: "past", rank: 1, votes: 60 },
    { ...base, rank: 1, votes: 0 },
    { ...base, rank: 2, status: "queued", votes: 8 },
    base,
  ];
  assert.deepEqual(standings(ignored), []);
  const ranked = standings([...ignored, ...entries]);
  assert.equal(ranked.length, 10);
  assert.equal(ranked[0].votes, 13);
  assert.equal(ranked[9].rank, 10);
});
