import assert from "node:assert/strict";
import test from "node:test";
import { projectDesign, mirror, palettes, recolour } from "../lib/world/interior/design";
import { placementIssue } from "../lib/world/interior/placement";
import { layoutSchema } from "../lib/world/types";
import { categories } from "../lib/world/weekly";

test("every category produces a distinct, branded, editable room with a clear entrance", () => {
  const templates = new Set<string>();
  for (const category of categories) {
    const studio = { category, color: "#1d6644", url: "https://creative.example.org/demo" };
    const { name, pieces } = projectDesign(studio);
    templates.add(name);
    assert.ok(pieces.some((piece) => piece.color === studio.color));
    for (const palette of palettes(studio)) {
      const result = mirror(recolour(pieces, palette.tones));
      assert.ok(layoutSchema.safeParse(result).success);
      result.forEach((piece, i) => assert.equal(placementIssue(piece, result, i), ""));
      assert.deepEqual(mirror(result), recolour(pieces, palette.tones));
    }
    assert.deepEqual(projectDesign(studio).pieces, pieces);
  }
  assert.equal(templates.size, categories.length);
});

test("changing the palette and mirroring keep attachments, orientation and editor history intact", () => {
  const studio = { color: "#a87612", category: "games", url: "https://example.org" };
  const piece = {
    kind: "screen",
    x: -5,
    z: 1,
    turn: 3,
    note: "Film",
    scale: 0.75,
    url: "https://example.org/watch?v=4",
    image: "/api/world/studios/example/art/0?v=42",
  };
  const room = layoutSchema.parse([piece]);
  const palette = palettes(studio)[1];
  assert.deepEqual(mirror(recolour(room, palette.tones)), [
    { ...piece, color: palette.tones[0], x: 5, turn: 1 },
  ]);
  assert.deepEqual(room, [piece]);
});

test("unsafe links and excess exhibits are rejected before draft recovery", () => {
  const piece = { kind: "plant", x: 2, z: 2, turn: 0, note: "New leaf" };
  for (const url of [
    "javascript:alert(1)",
    "https://localhost",
    "https://127.0.0.1",
    "https://user@host.org",
    "https://example.org:8080",
  ]) {
    assert.equal(layoutSchema.safeParse([{ ...piece, url }]).success, false);
  }
  assert.equal(layoutSchema.safeParse(Array(7).fill(piece)).success, false);
  assert.equal(layoutSchema.safeParse(Array(6).fill(piece)).success, true);
});
