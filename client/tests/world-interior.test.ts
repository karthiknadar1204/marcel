import assert from "node:assert/strict";
import test from "node:test";
import { Group, Mesh, MeshBasicMaterial, PlaneGeometry, Raycaster, Vector3 } from "three";
import { pickDisplay } from "../lib/world/interior/exhibits";
import { onDisplay } from "../lib/world/interior/furniture";
import { furnishing } from "../lib/world/interior/objects";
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

test("art without a note gets its own display number while bare furniture stays unmarked", () => {
  const pieces = layoutSchema.parse([
    { kind: "plant", x: 2, z: 1, turn: 0 },
    { kind: "poster", x: 2, z: -2, turn: 0, image: "/api/world/studios/artist/art/1?v=321" },
    { kind: "desk", x: -2, z: 1, turn: 0, note: "Research" },
    { kind: "rug", x: 1, z: 2, turn: 0, url: "https://example.org/story" },
  ]);
  assert.deepEqual(pieces.filter(onDisplay).map((p) => p.kind), ["poster", "desk", "rug"]);
});

test("a click picks the nearest exhibit ahead of the back wall, including exhibit zero", () => {
  const root = new Group();
  const wall = new Mesh(new PlaneGeometry(5.6, 2.92), new MeshBasicMaterial());
  wall.position.set(0, 1.87, -4.745);
  root.add(wall);
  const stage = furnishing(root, "#224488");
  stage.arrange([
    { kind: "screen", x: 0, z: -2, turn: 0 },
    { kind: "screen", x: 0, z: 2, turn: 0 },
  ]);
  root.updateMatrixWorld(true);
  const [back, front] = stage.models.children;
  front.userData.exhibit = 0;
  back.userData.exhibit = 1;
  const ray = new Raycaster(new Vector3(0, 1.75, 6), new Vector3(0, 0, -1));
  assert.equal(pickDisplay(ray, [wall, back, front]), 0);
  assert.equal(pickDisplay(ray, [wall, back]), 1);
  assert.equal(pickDisplay(ray, [wall]), "panel");
  ray.ray.origin.x = 4;
  assert.equal(pickDisplay(ray, [wall, front, back]), undefined);
  stage.dispose();
  wall.geometry.dispose();
  wall.material.dispose();
});
