import {withoutEraData} from "./helpers/era-preservation.js";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as data from "../src/data.js";
import { fingerprint } from "./helpers/content-fingerprint.js";
test("time content appends without changing any old block, item, recipe, Creative index or other exported game rule", () => {
  const b = JSON.parse(
    readFileSync(
      new URL(
        "../reference/time-content-preserved-2.32.0.json",
        import.meta.url,
      ),
    ),
  );
  const additions = ["time_machine", "powered_time_machine", "time_stone"];
  for (const [k, hash] of Object.entries(b.hashes)) {
    let value = withoutEraData(k,data[k]);
    if (["BLOCKS", "CREATIVE_ITEMS", "RECIPES"].includes(k))
      value = value.slice(0, b.counts[k]);
    if (["ITEMS", "B"].includes(k))
      value = Object.fromEntries(
        Object.entries(value).filter(([name]) => !additions.includes(name)),
      );
    assert.equal(fingerprint(value), hash, k);
  }
});
