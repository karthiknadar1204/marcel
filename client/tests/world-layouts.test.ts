import assert from "node:assert/strict";
import test from "node:test";
import { layouts } from "../lib/world/interior/layouts";
import { emptySpot, placementIssue } from "../lib/world/interior/placement";
import { furnitureOptions } from "../lib/world/interior/furniture";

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
