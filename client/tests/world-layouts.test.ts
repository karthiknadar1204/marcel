import assert from "node:assert/strict";
import test from "node:test";
import { layouts } from "../lib/world/interior/layouts";
import { emptySpot, placementIssue } from "../lib/world/interior/placement";
import { Group } from "three";
import { furnishing } from "../lib/world/interior/objects";
import { layoutSchema } from "../lib/world/types";
import { footprint, furnitureOptions } from "../lib/world/interior/furniture";

for (const { name, pieces } of layouts) {
  test(name + " fits the studio and allows a visitor to enter and add furniture", () => {
    assert.ok(pieces.length < 24);
    for (const [i, item] of pieces.entries()) {
      assert.equal(placementIssue(item, pieces, i), "", item.kind);
    }
    for (const { kind } of furnitureOptions) {
      const addition = emptySpot(kind, pieces);
      assert.ok(addition, kind);
      assert.equal(placementIssue(addition, pieces, -1), "");
    }
  });
}

test("resized pieces use the same dimensions for placement, collision, picking and rendered geometry", () => {
  const poster = { kind: "poster" as const, x: 4.8, z: -2, turn: 0, color: "#6a856e", scale: 0.75 };
  const items = layoutSchema.parse([{ kind: "rug", x: 0, z: 0, turn: 0 }, poster]);
  assert.equal(placementIssue(poster, items, 1), "");
  assert.match(placementIssue({ ...poster, scale: 1.5 }, items, 1), /walls/);
  const rotated = { ...poster, scale: 1.5, turn: 1 };
  assert.equal(placementIssue(rotated, items, 1), "");
  assert.deepEqual(footprint(rotated), { x: 4.8, z: -2, w: 0.45 * 1.5, d: 1.6 * 1.5 });
  const parts = furnishing(new Group(), "#111111");
  parts.arrange(items);
  const object = parts.models.children[1];
  assert.equal(object.name, "poster");
  assert.equal(object.userData.piece, 1);
  assert.equal(object.scale.x, 0.75);
  parts.arrange([items[0], rotated]);
  assert.equal(parts.models.children[1], object);
  assert.equal(object.rotation.y, -Math.PI / 2);
  assert.equal(object.scale.x, 1.5);
  parts.arrange([]);
  assert.equal(parts.models.children.length, 0);
  parts.dispose();
});
