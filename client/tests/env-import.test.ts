import assert from "node:assert/strict";
import test from "node:test";
import { parseEnv } from "../lib/env-import";

test("imports quoted multiline values and literal expressions from an env file", () => {
  const file = '\uFEFF# Example\r\nexport REGION=local # comment\r\nLABEL="one#two\nthree"\nURL=https://example.org/?a=b\nREF=\' ${REGION} \'\nEMPTY=\nREGION=west\n__proto__=literal';
  assert.deepEqual([...parseEnv(file)], [
    ["REGION", "west"], ["LABEL", "one#two\nthree"], ["URL", "https://example.org/?a=b"],
    ["REF", " ${REGION} "], ["EMPTY", ""], ["__proto__", "literal"],
  ]);
});

test("identifies malformed imports without including values in errors", () => {
  assert.throws(() => parseEnv('PUBLIC=ok\nMALFORMED'), /Line 2 needs a variable name/);
  assert.throws(() => parseEnv('KEY="sample'), /Close the quoted value that starts on line 1/);
  assert.throws(() => parseEnv('KEY="sample"extra'), /Unexpected text after the value on line 1/);
  assert.throws(() => parseEnv("# empty"), /Add at least one KEY=value pair/);
});
