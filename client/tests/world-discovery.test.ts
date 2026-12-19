import assert from "node:assert/strict";
import test from "node:test";
import { directory, personalDirectory, showcase } from "../lib/world/directory";
import { explore, guideAnswers } from "../lib/world/discovery";
import type { Studio } from "../lib/world/types";
import { areaForSlot } from "../lib/world/weekly";

test("private, queued and archived studios stay out of discovery even when saved", () => {
  const studios: Studio[] = [
    { ...showcase[1], slug: "preview:my-project" },
    { ...showcase[2], slug: "private-draft" },
    { ...showcase[3], status: "queued" },
    { ...showcase[4], status: "past" },
    showcase[0],
  ];
  for (const filter of ["All", "Saved", "Top voted", "Newest"] as const) {
    assert.deepEqual(explore(studios, "", filter, "", studios.map(s => s.slug)), [showcase[0]]);
  }
});

test("a project search combines guide fields, tags, neighbourhood and saved state", () => {
  const studio = { ...showcase[0], guide: { maker: "Ana", tags: ["OpenGL"], lookingFor: "Artists" } };
  const studios = [studio, ...showcase.slice(1)];
  const area = areaForSlot(studio.slot).id;
  assert.deepEqual(explore(studios, "  ANA  opengl Artist  ", "Looking for help", area, []), [studio]);
  assert.deepEqual(explore(studios, "ana", "Saved", area, []), []);
  assert.deepEqual(explore(studios, "", "Saved", area, [studio.slug]), [studio]);
  assert.deepEqual(explore(studios, "ana", "All", areaForSlot(0).id, []), []);
});

test("switching between newest and top voted preserves the original order", () => {
  const first = { ...showcase[0], publishedAt: "2026-12-18T14:00:00.000Z", rank: 2 };
  const second = { ...showcase[1], publishedAt: "2026-12-17T14:00:00.000Z", rank: 1 };
  const studios = [showcase[2], first, second];
  assert.deepEqual(explore(studios, "", "Newest", "", []), [first, second, showcase[2]]);
  assert.deepEqual(explore(studios, "", "Top voted", "", []), [second, first, showcase[2]]);
  assert.deepEqual(studios, [showcase[2], first, second]);
});

test("plot numbers match the current address and combine with text and filters", () => {
  const studio = showcase[0];
  for (const address of ["#41", "041", "Studio 41", "plot #41", "three # 41", "#41 WebGL"]) {
    assert.deepEqual(explore(showcase, address, "All", "", []), [studio]);
  }
  const relocated = directory([{ ...showcase[1], slot: studio.slot }], null);
  assert.deepEqual(explore(relocated, "#41", "All", "", []).map(s => s.name), ["Bun"]);
  for (const address of ["0", "#101", "#41 #42", "#41 SQL"]) {
    assert.deepEqual(explore(showcase, address, "All", "", []), []);
  }
  assert.deepEqual(explore(showcase, "#41", "Saved", "", []), []);
  assert.deepEqual(explore(showcase, "#41", "All", areaForSlot(0).id, []), []);
});

test("studio answers use only published guide fields, descriptions and exhibit notes", () => {
  for (const studio of showcase) {
    assert.ok(guideAnswers(studio).some(answer => answer.answer === studio.guide?.maker));
    assert.ok(studio.guide?.tags?.length);
    assert.ok(!studio.guide?.lookingFor);
  }
  const studio = { ...showcase[0], description: "", guide: null, furniture: [] };
  assert.deepEqual(guideAnswers(studio).map(item => item.answer), ["threejs.org"]);
  const guide = { maker: "Ana", update: "New editor", canHelp: "Design", lookingFor: "Beta readers" };
  assert.deepEqual(guideAnswers({ ...studio, guide }).map(item => item.answer),
    ["Ana", "New editor", "Beta readers", "Design"]);
});

test("personal previews use spare plots before displacing a public city pick", () => {
  const project = { id: "id", name: "Private site", url: "https://owner.example.org/" };
  const me = { id: "a", name: "Owner", workspaceSlug: "owner", projects: [project], profile: null, pose: null, saved: [] };
  const personal = personalDirectory({ me, studios: [] }, null);
  assert.deepEqual(explore(personal, "", "All", "", []), directory([], null));
  assert.deepEqual(explore(personal, "private", "All", "", []), []);
  const studios = Array.from({ length: 99 }, (_, i) => ({
    ...showcase[1], slug: "studio-" + i, slot: i + 1, url: "https://project" + i + ".example.org/",
  }));
  const full = personalDirectory({ me, studios }, null);
  assert.equal(full.length, 100);
  assert.equal(full.find(s => s.projectId === project.id)?.slot, 0);
});
