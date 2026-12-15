import test from "node:test";
import assert from "node:assert/strict";
import { showcase } from "../lib/world/directory";
import { areaForSlot, capacity, categories, freeSlot, hallWinners, standings } from "../lib/world/weekly";
import { worldSchema } from "../lib/world/types";
import { lots } from "../lib/world/layout";

test("the weekly city fills all five neighbourhoods before wrapping and never allocates a 101st plot", () => {
  assert.equal(capacity, 100);
  assert.equal(lots.length, capacity);
  for (const category of categories) {
    const used = new Set<number>();
    for (let n = 0; n < capacity; n++) {
      const slot = freeSlot(used, category);
      assert.ok(slot !== undefined && !used.has(slot));
      if (n < 20) assert.equal(areaForSlot(slot).id, category);
      used.add(slot);
    }
    assert.equal(freeSlot(used, category), undefined);
    used.delete(47);
    assert.equal(freeSlot(used, category, 344), 47);
  }
});

test("queued projects never rank and a week with no votes has no winner", () => {
  const first = { ...showcase[0], rank: 1, votes: 2, status: "active" as const };
  const second = { ...showcase[1], rank: 2, votes: 2, status: "active" as const };
  const waiting = { ...showcase[2], rank: null, votes: 0, status: "queued" as const };
  assert.deepEqual(standings([second, waiting, first]), [first, second]);
  const week = { startsAt: "2026-12-14T00:00:00.000Z", endsAt: "2026-12-21T00:00:00.000Z", queued: 1 };
  const history = [
    { startsAt: "2026-12-07T00:00:00.000Z", standings: [first, second] },
    { startsAt: "2026-11-30T00:00:00.000Z", standings: [{ ...first, votes: 0 }] },
  ];
  const world = worldSchema.parse({ me: null, studios: [first, second], week, history, mine: [waiting] });
  assert.deepEqual(
    hallWinners(world.history ?? []).map((w) => w.slug),
    [first.slug],
  );
});
