import assert from "node:assert/strict";
import test from "node:test";
import { Box3, DirectionalLight, Fog, Group, InstancedMesh, Scene, Vector3 } from "three";
import { atmosphere } from "../lib/world/atmosphere";
import { Ground } from "../lib/world/city/ground";
import { pavilion } from "../lib/world/city/pavilion";
import { atlasGeometry } from "../lib/world/city/signs";
import { buildStreets } from "../lib/world/city/studios";
import { showcase } from "../lib/world/directory";
import { placementIssue } from "../lib/world/interior/placement";
import { buildings, lots } from "../lib/world/layout";
import { studioSchema } from "../lib/world/types";
import { Batch, Shapes } from "../lib/world/city/shapes";

const image = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=";

test("the plaza stays clear at street height and flight extends the horizon", () => {
  const scene = new Scene();
  const sky = atmosphere(scene);
  sky.setNight(false);
  sky.update(new Vector3(0, 24, 43), 0);
  const fog = scene.fog;
  assert.ok(fog instanceof Fog);
  const distance = fog.far;
  assert.ok(fog.near >= 72 && distance > 100);
  const sun = scene.children.find((child) => child instanceof DirectionalLight);
  assert.ok(sun);
  const daylight = sun.intensity;
  sky.update(new Vector3(0, 65, 0), 1);
  assert.ok(fog.far > distance);
  sky.setNight(true);
  assert.ok(sun.intensity < daylight);
  sky.dispose();
  assert.equal(scene.children.length, 0);
  assert.equal(scene.fog, null);
});

test("instanced props receive a darker base without tinting illuminated signs", () => {
  const group = new Group();
  const shapes = new Shapes();
  const objects = new Batch();
  objects.box(0, 1, 0, 2, 2, 2, "#fdfdfd");
  objects.shape("glow", 0, 2, 0, 1, 1, 1, "#eebb44");
  objects.finish(shapes, group);
  const [box, sign] = group.children;
  assert.ok(box instanceof InstancedMesh && sign instanceof InstancedMesh);
  const vertices = box.geometry.getAttribute("position");
  const colors = box.geometry.getAttribute("color");
  for (let i = 0; i < vertices.count; i++) {
    if (vertices.getY(i) < 0) assert.ok(colors.getX(i) < 1);
    else assert.equal(colors.getX(i), 1);
  }
  assert.equal(sign.material.vertexColors, false);
  shapes.dispose();
});

test("each featured project has a unique layout with a clear entrance and furniture inside its plot", () => {
  const unique = new Set(showcase.map((studio) => JSON.stringify(studio.furniture)));
  assert.equal(unique.size, showcase.length);
  for (const studio of showcase) {
    const { slot, furniture } = studioSchema.parse(studio);
    assert.ok(furniture);
    for (const [index, item] of furniture.entries()) {
      assert.equal(placementIssue(item, furniture, index), "", studio.name + " / " + item.kind);
    }
    const shapes = new Shapes();
    const batch = new Batch();
    const group = new Group();
    const lot = lots[slot];
    pavilion(batch, lot, studio);
    batch.finish(shapes, group);
    const box = new Box3().setFromObject(group);
    assert.ok(box.min.x >= lot.x - 5.2 && box.max.x <= lot.x + 5.2);
    assert.ok(box.min.z >= lot.z - 5 && box.max.z <= lot.z + 5);
    assert.ok(box.max.y <= 4.12);
    shapes.dispose();
  }
});

test("a full weekly lineup opens all 100 plots, and restored buildings regain their camera clearance", () => {
  const group = new Group();
  const shapes = new Shapes();
  const ground = new Ground("Test district", []);
  const streets = buildStreets(group, shapes, ground);
  streets.refresh([], undefined);
  const heights = buildings.map((b) => b.height);
  assert.ok(heights.some((height) => height && height > 10));
  const full = lots.map(({ slot }) => ({ ...showcase[slot % showcase.length], slot }));
  streets.refresh(full, undefined);
  for (const { slot } of lots) assert.equal(buildings[slot].height, 4.12);
  const meshes = () => group.children.flatMap((row) => row.children.map((mesh) => mesh.uuid));
  const original = meshes();
  assert.ok(original.length);
  const decorated = full.map((studio) => ({
    ...studio,
    furniture: studio.furniture?.map((item) => item.kind === "rug" ? { ...item, image } : item),
  }));
  streets.refresh(decorated, undefined);
  assert.deepEqual(meshes(), original);
  streets.refresh([], undefined);
  assert.deepEqual(buildings.map((b) => b.height), heights);
  streets.dispose();
  shapes.dispose();
  ground.dispose();
});

test("the shared street atlas adds only the furnished art panels, then hides them when entering", () => {
  const project = showcase[0];
  const studio = {
    ...project,
    furniture: [
      { kind: "poster" as const, x: 3, z: 2, turn: 2, image, scale: 1.25 },
      { kind: "rug" as const, x: 0, z: 1, turn: 1, image },
    ],
  };
  const map = new Map([[studio.slot, studio]]);
  const base = atlasGeometry(new Map([[project.slot, project]]), undefined);
  const outside = atlasGeometry(map, undefined);
  const inside = atlasGeometry(map, studio.slot);
  assert.equal(outside.attributes.position.count - base.attributes.position.count, 8);
  assert.equal(base.attributes.position.count - inside.attributes.position.count, 12);
  assert.ok(Array.from(outside.attributes.position.array).every(Number.isFinite));
  for (const geometry of [base, outside, inside]) geometry.dispose();
});

test("the sky follows flights to the map edges and night mode changes the sun and cloud cover", () => {
  const scene = new Scene();
  const sky = atmosphere(scene);
  sky.setNight(false);
  const clouds = scene.getObjectByName("Cloud banks");
  const disc = scene.getObjectByName("Sun and moon");
  assert.ok(clouds instanceof InstancedMesh);
  assert.ok(disc);
  const size = disc.scale.x;
  for (const sign of [-1, 1]) {
    const position = new Vector3(510 * sign, 65, -510 * sign);
    sky.update(position, 7);
    assert.ok(clouds.position.distanceTo(position) < 110);
    assert.ok(Math.abs(disc.getWorldPosition(new Vector3()).distanceTo(position) - 225) < 0.01);
  }
  sky.setNight(true);
  assert.ok(disc.scale.x < size);
  assert.equal(clouds.visible, false);
  sky.setNight(false);
  assert.equal(clouds.visible, true);
  assert.equal(disc.scale.x, size);
  sky.dispose();
  assert.equal(scene.children.length, 0);
});
