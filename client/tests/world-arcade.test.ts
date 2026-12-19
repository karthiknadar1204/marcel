import assert from "node:assert/strict";
import test from "node:test";
import { challenges } from "../lib/world/challenges";
import { computerMove, drop, emptyBoard, winningRun } from "../lib/world/four";
import { progressAt, wordsPerMinute } from "../lib/world/sprint";
import { progressSchema, restore } from "../lib/world/progress";

test("daily objectives rotate across all circuits, table games, stunts and fishing", () => {
  const week = Array.from({ length: 7 }, (_, i) => challenges(21130 + i));
  assert.equal(new Set(week.flat()).size, 8);
  for (const tasks of week) assert.equal(new Set(tasks).size, 3);
});

test("the computer blocks a horizontal win and prefers a winning move", () => {
  const start = emptyBoard();
  const threat = [0, 1, 2].reduce((board, col) => drop(board, col, 1), start);
  assert.deepEqual(computerMove(threat), drop(threat, 3, 2));
  const attack = [6, 6, 6].reduce((board, col) => drop(board, col, 2), threat);
  const win = computerMove(attack);
  assert.deepEqual(win, drop(attack, 6, 2));
  assert.deepEqual(winningRun(win), [20, 27, 34, 41]);
  assert.equal(drop(win, 0, 1), win);
  assert.deepEqual(start, emptyBoard());
});

test("four in a row detects diagonal wins and rejects full columns", () => {
  const full = [0, 0, 0, 0, 0, 0].reduce((board, col, i) => drop(board, col, i % 2 ? 2 : 1), emptyBoard());
  assert.equal(drop(full, 0, 1), full);
  const turns = [0, 1, 1, 2, 4, 2, 2, 3, 4, 3, 5, 3, 3];
  for (const mirror of [true, false]) {
    const match = turns.reduce(
      (board, col, i) => drop(board, mirror ? 6 - col : col, i % 2 ? 2 : 1),
      emptyBoard(),
    );
    assert.equal(winningRun(match)?.length, 4);
  }
});

test("a typing race counts correct prefixes and uses five characters per word", () => {
  assert.equal(progressAt("go home", "go hame"), 4);
  assert.equal(progressAt("go home", "go home"), 7);
  assert.equal(wordsPerMinute(75, 15000), 60);
  assert.equal(wordsPerMinute(0, 0), 0);
});

test("a returning guest keeps both the fastest boat lap and typing record", () => {
  const guest = restore(null, null, null, "1234");
  const saved = progressSchema.parse(JSON.parse(JSON.stringify({ ...guest, wpm: 76, boatBest: 34.6 })));
  const next = restore(null, saved, null, "1234");
  assert.equal(next.wpm, 76);
  assert.equal(next.boatBest, 34.6);
});
