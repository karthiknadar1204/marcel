import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { studioLogo, studioColor, artworkColor } from "../lib/world/identity";
import { showcase } from "../lib/world/directory";

test("each local showcase has its own bundled mark", () => {
  const logos = showcase.map(studioLogo);
  assert.equal(new Set(logos).size, showcase.length);
  for (const path of logos) assert.ok(existsSync("public" + path));
});

test("studios keep their design across paths and avoid external logo requests from visitors", () => {
  const url = "https://www.example.org/studio";
  assert.equal(studioColor(url), studioColor("example.org"));
  const logo = studioLogo({ url });
  assert.ok(logo?.startsWith("data:image/svg+xml,"));
  assert.equal(logo, studioLogo({ url: "https://example.org", banner: "https://example.org/logo.png" }));
  assert.notEqual(logo, studioLogo({ url: "https://other.example.org" }));
  const banner = "/api/world/studios/project/banner?v=3";
  assert.equal(studioLogo({ url, banner }), banner);
});

test("artwork supplies a readable accent unless the artwork is neutral", () => {
  assert.equal(artworkColor(new Uint8ClampedArray([21, 96, 123, 255])), "#15607b");
  assert.equal(artworkColor(new Uint8ClampedArray([225, 225, 225, 255])), undefined);
});
