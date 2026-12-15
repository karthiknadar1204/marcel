import assert from "node:assert/strict";
import test from "node:test";
import { circuit, startingLine, TimeTrial } from "../lib/world/activities";
import { cleanUrl, directory, isPreview, personalDirectory, showcase } from "../lib/world/directory";
import { spawn } from "../lib/world/layout";
import { progressSchema, restore, restingPose } from "../lib/world/progress";

test("saved sessions resume on land and water, guest progress transfers once", () => {
  const guest = restore(null, null, null, "66dd");
  guest.pose = { ...spawn, z: 77, y: -0.18, mode: "boat", speed: 14 };
  guest.profile.style = "bun";
  const account = {
    id: "1",
    name: "Builder",
    workspaceSlug: "builder-1000",
    projects: [],
    profile: null,
    pose: null,
    saved: [],
  };
  const revived = restore(account, progressSchema.parse(JSON.parse(JSON.stringify(guest))), null, "66dd");
  assert.deepEqual(revived, guest);
  assert.equal(restingPose(revived.pose).speed, 0);
  assert.equal(restingPose(revived.pose).y, -0.18);
  const remote = restore({ ...account, pose: spawn }, guest, revived, "66dd");
  assert.deepEqual(remote.pose, spawn);
  assert.ok(!progressSchema.safeParse({ ...guest, pose: { ...spawn, x: 5000 } }).success);
});

test("one hundred active studios take precedence over previews and city picks", () => {
  const projects = Array.from({ length: 100 }, (_, slot) => ({
    ...showcase[0],
    slug: "sample-" + slot,
    url: "https://example" + slot + ".org/",
    slot,
  }));
  const draft = { ...showcase[1], slug: "private-draft" };
  assert.deepEqual(directory(projects, draft), projects);
  const list = directory(projects.slice(0, 99), draft);
  assert.equal(list.at(-1)?.slot, 99);
  assert.equal(list.at(-1)?.slug, "private-draft");
  assert.equal(new Set(list.map((x) => x.slot)).size, 100);
  const curated = directory([{ ...projects[0], url: "https://www.threejs.org/other" }], null);
  assert.ok(!curated.some((s) => s.slug === "pick-threejs"));
});

test("external links omit credentials, tracking data and unsupported protocols", () => {
  assert.equal(cleanUrl("site.example/app/?test=1#part"), "https://site.example/app");
  for (const bad of [
    "http://site.example",
    "https://a:b@site.example",
    "javascript:alert(1)",
    "localhost",
    "127.0.0.1",
  ])
    assert.throws(() => cleanUrl(bad));
});

test("time trial only advances in sequence and stops at finish", () => {
  const race = new TimeTrial();
  const visit = (i: number) => race.tick({ ...startingLine, ...circuit[i] }, 1);
  visit(5);
  assert.equal(race.index, 0);
  circuit.forEach((_, i) => visit(i));
  assert.ok(race.finished);
  visit(1);
  assert.equal(race.elapsed, circuit.length + 1);
});

test("a newer device save wins during an interrupted sync and account changes are respected", () => {
  const account = {
    id: "1",
    name: "Builder",
    workspaceSlug: "builder-1000",
    projects: [],
    profile: null,
    pose: spawn,
    saved: [],
    savedAt: 35,
  };
  const local = restore(account, null, null, "66dd");
  local.pose = { ...spawn, room: "example", z: 3 };
  local.saved = ["example"];
  local.savedAt = 37;
  assert.deepEqual(restore(account, null, local, "66dd"), local);
  const newer = restore({ ...account, savedAt: 39 }, null, local, "66dd");
  assert.equal(newer.pose.room, undefined);
  assert.deepEqual(newer.saved, []);
});

test("only the owner sees their unpublished production sites and publishing replaces the preview", () => {
  const project = { name: "Ocean", url: "https://ocean.example.org", id: "abc" };
  const me = {
    id: "a",
    name: "Builder",
    workspaceSlug: "builder-1000",
    projects: [project],
    profile: null,
    pose: null,
    saved: [],
  };
  const initial = personalDirectory({ me, studios: [] }, null);
  assert.ok(initial[0].mine && isPreview(initial[0]));
  assert.equal(initial[0].projectId, project.id);
  assert.ok(!personalDirectory({ me: null, studios: [] }, null).some((s) => s.url === project.url));
  const live = { ...initial[0], slug: "ocean-1234" };
  const result = personalDirectory({ me, studios: [live] }, null);
  assert.equal(result.filter((s) => s.url === project.url).length, 1);
  assert.ok(!isPreview(result[0]));
});
