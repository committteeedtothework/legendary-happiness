import test from "node:test";
import assert from "node:assert/strict";
import { browseWorlds } from "../src/world-browser.js";
import { loadWorldOnce } from "../src/world-load.js";

test("world search matches normalized names and seeds, sorts naturally and leaves the stored list intact", () => {
  const worlds = [
    { id: "a", name: "World 10", seed: "Birch", updated: 100 },
    { id: "b", name: "World 2", seed: "Meadow", updated: 200 },
    { id: "c", name: "Ｃａｖｅ", seed: "Birch", updated: 50 },
  ];
  assert.deepEqual(
    browseWorlds(worlds).map((w) => w.id),
    ["b", "a", "c"],
  );
  assert.deepEqual(
    browseWorlds(worlds, "world", "name").map((w) => w.id),
    ["b", "a"],
  );
  assert.deepEqual(
    browseWorlds(worlds, " BIRCH ").map((w) => w.id),
    ["a", "c"],
  );
  assert.deepEqual(
    browseWorlds(worlds, "cave").map((w) => w.id),
    ["c"],
  );
  assert.equal(browseWorlds(worlds, "missing").length, 0);
  assert.deepEqual(
    worlds.map((w) => w.id),
    ["a", "b", "c"],
  );
});

test("repeated Play requests share one restore and a failed load can be retried", async () => {
  const game = {},
    calls = [];
  let finish;
  const restore = (id) => {
    calls.push(id);
    return new Promise((resolve) => {
      finish = resolve;
    });
  };
  const first = loadWorldOnce(game, "one", restore);
  const repeated = loadWorldOnce(game, "two", restore);
  assert.equal(first, repeated);
  await Promise.resolve();
  assert.deepEqual(calls, ["one"]);
  finish("restored");
  assert.equal(await repeated, "restored");
  assert.equal(game.loadingWorld, null);
  await assert.rejects(
    loadWorldOnce(game, "bad", () => {
      throw Error("Read failed");
    }),
    /Read failed/,
  );
  assert.equal(game.loadingWorld, null);
  assert.equal(
    await loadWorldOnce(game, "retry", async () => "ready"),
    "ready",
  );
});
