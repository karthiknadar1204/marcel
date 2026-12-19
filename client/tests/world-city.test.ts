import assert from "node:assert/strict";
import test from "node:test";
import { DirectionalLight, Fog, Group, InstancedMesh, Scene, Vector3 } from "three";
import { atmosphere } from "../lib/world/atmosphere";
import { Batch, Shapes } from "../lib/world/city/shapes";

test("the plaza stays clear at street height and flight extends the horizon", () => {
  const scene = new Scene();
  const sky = atmosphere(scene);
  sky.setNight(false);
  sky.update(new Vector3(0, 24, 43), 0);
  const fog = scene.fog;
  assert.ok(fog instanceof Fog);
  const distance = fog.far;
  assert.ok(fog.near > 24 && distance > 100);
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
