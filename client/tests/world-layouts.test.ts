import assert from "node:assert/strict";
import test from "node:test";
import { layouts } from "../lib/world/interior/layouts";
import { emptySpot, placementIssue } from "../lib/world/interior/placement";
import { Box3, Group } from "three";
import { frame } from "../lib/world/city/pavilion";
import { Batch, Shapes } from "../lib/world/city/shapes";
import { room } from "../lib/world/interior/room";
import { lots, neighbourhoods, plotsPerNeighbourhood } from "../lib/world/layout";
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

test("the studio interior fits the street pavilion in each district and in the draft editor", () => {
  const slots = neighbourhoods.map((_, i) => i * plotsPerNeighbourhood);
  for (const slot of [...slots, lots.length + 3]) {
    const root = new Group();
    const shell = room(root, slot, "#236f89");
    shell.update(1, 1 / 60);
    const outside = new Group();
    const shapes = new Shapes();
    const batch = new Batch();
    frame(batch, slot % lots.length, "#236f89", true);
    batch.finish(shapes, outside);
    const exterior = new Box3().setFromObject(outside);
    assert.ok(new Box3().setFromObject(root).equals(exterior), "Unexpected geometry in district slot " + slot);
    shapes.dispose();
    shell.dispose();
  }
});

test("room artwork is restricted to Marcel images and known file formats", () => {
  const poster = { kind: "poster", x: 0, z: 0, turn: 0 };
  const route = "/api/world/studios/green-room/art/23?v=1761621000000";
  assert.ok(layoutSchema.safeParse([{ ...poster, image: route }]).success);
  for (const image of [route.replace("/23?", "/24?"), "https://example.org" + route, route + "&x=1"]) {
    assert.equal(layoutSchema.safeParse([{ ...poster, image }]).success, false);
  }
});
