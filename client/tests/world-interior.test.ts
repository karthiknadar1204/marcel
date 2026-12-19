import assert from "node:assert/strict";
import test from "node:test";
import { showcase } from "../lib/world/directory";
import { layoutSchema } from "../lib/world/types";

test("each showcase studio has distinct exhibits linking to its own project", () => {
  for (const studio of showcase) {
    const pieces = layoutSchema.parse(studio.furniture);
    const displays = pieces.filter((p) => p.note && p.url);
    assert.ok(displays.length >= 2, studio.name);
    assert.equal(new Set(displays.map((p) => p.url)).size, displays.length);
    for (const item of displays) assert.equal(new URL(item.url!).origin, new URL(studio.url).origin);
  }
});
