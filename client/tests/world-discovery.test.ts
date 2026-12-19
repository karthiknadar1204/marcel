import assert from "node:assert/strict";
import test from "node:test";
import { showcase } from "../lib/world/directory";
import { explore } from "../lib/world/discovery";
import type { Studio } from "../lib/world/types";
import { areaForSlot } from "../lib/world/weekly";

test("private, queued and archived studios stay out of discovery even when saved", () => {
  const studios: Studio[] = [
    { ...showcase[1], slug: "preview:my-project" },
    { ...showcase[2], slug: "private-draft" },
    { ...showcase[3], status: "queued" },
    { ...showcase[4], status: "past" },
    showcase[0],
  ];
  for (const filter of ["All", "Saved", "Top voted", "Newest"] as const) {
    assert.deepEqual(explore(studios, "", filter, "", studios.map(s => s.slug)), [showcase[0]]);
  }
});

test("a project search combines guide fields, tags, neighbourhood and saved state", () => {
  const studio = { ...showcase[0], guide: { maker: "Ana", tags: ["OpenGL"], lookingFor: "Artists" } };
  const studios = [studio, ...showcase.slice(1)];
  const area = areaForSlot(studio.slot).id;
  assert.deepEqual(explore(studios, "  ANA  opengl Artist  ", "Looking for help", area, []), [studio]);
  assert.deepEqual(explore(studios, "ana", "Saved", area, []), []);
  assert.deepEqual(explore(studios, "", "Saved", area, [studio.slug]), [studio]);
  assert.deepEqual(explore(studios, "ana", "All", areaForSlot(0).id, []), []);
});

test("switching between newest and top voted preserves the original order", () => {
  const first = { ...showcase[0], publishedAt: "2026-12-18T14:00:00.000Z", rank: 2 };
  const second = { ...showcase[1], publishedAt: "2026-12-17T14:00:00.000Z", rank: 1 };
  const studios = [showcase[2], first, second];
  assert.deepEqual(explore(studios, "", "Newest", "", []), [first, second, showcase[2]]);
  assert.deepEqual(explore(studios, "", "Top voted", "", []), [second, first, showcase[2]]);
  assert.deepEqual(studios, [showcase[2], first, second]);
});
