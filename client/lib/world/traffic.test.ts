import assert from "node:assert/strict";
import test from "node:test";
import { Raycaster, Scene, SkinnedMesh, Vector3 } from "three";
import { createActor } from "./actors";
import { fleet } from "./actors/garage";
import { createCrowd } from "./crowd";
import { idle, Motion } from "./motion";
import { buildings, distance, spawn } from "./layout";
import { onLand } from "./geography";
import { destinations, regionalHeight } from "./region";
import { createTraffic } from "./traffic";
import { locate, trafficRoutes } from "./traffic-routes";
import { poseSchema, type Pose } from "./types";

const profile = { name: "Ada", color: "#429dcc", hair: "#392a28", skin: "#dfac80", style: "cap", photo: "" };
const dt = 1 / 60;

test("walk up to the starter car, drive, exit, and return to the same empty car", () => {
  const scene = new Scene();
  const crowd = createCrowd(scene, []);
  const motion = new Motion(spawn, []);
  motion.traffic = crowd.blocked;
  crowd.update(0, dt, motion.pose);
  assert.equal(crowd.nearby(spawn), null);
  assert.equal(crowd.blocked(2, 13.2, 0.34), true);
  for (let i = 0; i < 28; i++) motion.step({ ...idle, forward: -1 }, dt, false, false);
  assert.equal(crowd.nearby(motion.pose), "Sunset Sprint");
  const car = crowd.take(motion.pose);
  assert.ok(car);
  assert.equal(car.carColor, "#ffad29");
  assert.equal(crowd.blocked(2, 13.2, 0.34), false);
  assert.equal(crowd.take(motion.pose), null);
  motion.teleport(car);
  for (let i = 0; i < 35; i++) motion.step({ ...idle, forward: 1 }, dt, false, false);
  const location = { ...motion.pose };
  assert.ok(distance(location, car) > 1.5);
  crowd.park(location, profile.color);
  motion.dismount();
  assert.equal(motion.pose.carColor, undefined);
  assert.equal(crowd.blocked(motion.pose.x, motion.pose.z, 0.34), false);
  assert.equal(crowd.blocked(location.x, location.z, 0.34), true);
  assert.equal(crowd.nearby(motion.pose), "Sunset Sprint");
  const empty = scene.children.find((o) => o.name === "Parked car" && distance(o.position, location) < 0.01);
  assert.ok(empty);
  assert.equal(empty.children.filter((o) => o instanceof SkinnedMesh && o.visible).length, 1);
  const again = crowd.take(motion.pose);
  assert.ok(again);
  assert.equal(again.carColor, location.carColor);
  assert.equal(again.yaw, location.yaw);
  assert.equal(distance(again, location), 0);
  assert.equal(again.speed, 0);
  crowd.dispose();
  assert.equal(scene.children.length, 0);
});

test("a passing driver brakes, steps out, reacts, walks away and leaves the car with the player", () => {
  const scene = new Scene();
  const traffic = createTraffic(scene, []);
  const player = { ...spawn, z: -29.4 };
  for (let i = 0; i < 620; i++) traffic.update(i * dt, dt, player);
  assert.ok(traffic.nearby(player));
  assert.equal(traffic.take({ ...player, room: "studio" }), null);
  assert.equal(traffic.take({ ...player, mode: "car" }), null);
  const target = scene.children.find(
    (o) => o.name === "Port Marcel traffic" && distance(o.position, player) < 3.55,
  );
  assert.ok(target);
  const stopped = target.position.clone();
  for (let i = 620; i < 660; i++) traffic.update(i * dt, dt, player);
  assert.ok(stopped.distanceTo(target.position) < 0.01);
  assert.ok(traffic.blocked(stopped.x, stopped.z, 0.34));
  const car = traffic.take(player);
  assert.ok(car && car.carColor);
  assert.equal(distance(car, stopped), 0);
  assert.equal(traffic.blocked(stopped.x, stopped.z, 0.34), false);
  const driver = scene.getObjectByName("Port Marcel driver");
  assert.equal(driver, target);
  for (let i = 660; i < 720; i++) traffic.update(i * dt, dt, car);
  const exit = driver.position.clone();
  assert.ok(distance(exit, car) > 1.7);
  for (let i = 720; i < 756; i++) traffic.update(i * dt, dt, car);
  assert.ok(driver.position.distanceTo(exit) < 0.01);
  for (let i = 756; i < 900; i++) traffic.update(i * dt, dt, car);
  assert.ok(driver.position.distanceTo(exit) > 2.2);
  traffic.dispose();
  assert.equal(scene.children.length, 0);
});

test("parking is district-local, rejects duplicates and excludes other players", () => {
  const scene = new Scene();
  const traffic = createTraffic(scene, []);
  const visitor = createActor(profile);
  const player = { ...spawn, x: 24, z: 7 };
  const car: Pose = { ...player, mode: "car", yaw: Math.PI / 2 };
  visitor.update(car, 0, dt);
  scene.add(visitor.root);
  traffic.update(0, dt, player);
  assert.equal(traffic.take(player), null);
  visitor.dispose();
  traffic.park(car, profile.color);
  traffic.park(car, profile.color);
  traffic.park({ ...car, carColor: "#ab6611" });
  const nearby = scene.children.filter((o) => o.name === "Parked car" && distance(o.position, player) < 5);
  assert.equal(nearby.length, 2);
  assert.ok(nearby[0].position.distanceTo(nearby[1].position) > 2);
  const district = { ...player, district: 3 };
  traffic.update(dt, dt, district);
  assert.equal(traffic.nearby(district), null);
  traffic.update(dt * 2, dt, player);
  assert.equal(traffic.take(player)?.carColor, profile.color);
  traffic.dispose();
  assert.equal(scene.children.length, 0);
});

test("a restored vehicle does not spawn inside a second parked car", () => {
  const scene = new Scene();
  const traffic = createTraffic(scene, []);
  traffic.update(0, dt, { ...spawn, mode: "car", x: 2, z: 13.2, carColor: "#ffad29" });
  assert.equal(traffic.blocked(2, 13.2, 0.34), false);
  traffic.dispose();
});

test("regional drivers use the road surface and bridge decks and visit all six regions", () => {
  const paths = new Set();
  for (const { pose, lane } of trafficRoutes()) {
    if (!lane || paths.has(lane.path)) continue;
    paths.add(lane.path);
    for (let i = 0; i < lane.length; i += 3) {
      lane.phase = i / lane.length;
      locate(pose, lane);
      poseSchema.parse(pose);
      assert.ok(onLand(pose.x, pose.z, 1.5), JSON.stringify(pose));
      assert.equal(pose.y, regionalHeight(pose.x, pose.z));
      assert.ok(
        !buildings.some(
          (b) => Math.abs(pose.x - b.x) < b.w / 2 + 1.5 && Math.abs(pose.z - b.z) < b.d / 2 + 1.5,
        ),
      );
    }
  }
  const scene = new Scene();
  const traffic = createTraffic(scene, []);
  for (const destination of destinations) {
    traffic.update(0, dt, { ...spawn, ...destination });
    assert.ok(
      scene.children.some((o) => o.name === "Port Marcel traffic"),
      destination.name,
    );
  }
  traffic.dispose();
});

test("each car keeps its body and paint after takeover and switching outfits", () => {
  const actor = createActor(profile);
  const parked = createActor(profile, false);
  for (const spec of fleet) {
    const pose: Pose = { ...spawn, mode: "car", carColor: spec.color };
    parked.update(pose, dt, dt);
    actor.update(pose, dt, dt);
    actor.setFirstPerson(true);
    actor.setProfile({ ...profile, color: "#ee99ab", style: "bun" });
    actor.root.updateMatrixWorld();
    const vehicle = actor.root.children.find((part) => part instanceof SkinnedMesh && part.visible);
    const empty = parked.root.children.find((part) => part instanceof SkinnedMesh && part.visible);
    assert.ok(vehicle instanceof SkinnedMesh && empty instanceof SkinnedMesh);
    assert.deepEqual(vehicle.geometry.attributes.color.array, empty.geometry.attributes.color.array);
    assert.deepEqual(vehicle.geometry.attributes.position.array, empty.geometry.attributes.position.array);
    const eye = actor.root.localToWorld(new Vector3(0, 1.62, 0));
    const ray = new Raycaster(eye, new Vector3(0, 0, -1));
    assert.equal(ray.intersectObject(vehicle).length, 0);
  }
  actor.dispose();
  parked.dispose();
});
