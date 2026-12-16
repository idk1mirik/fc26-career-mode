import test from "node:test";
import assert from "node:assert/strict";
import { eliteTier } from "../lib/elite.ts";

test("уровни редкости: обычный / звезда 86+ / элита 90+", () => {
  assert.equal(eliteTier(70), 0);
  assert.equal(eliteTier(85), 0);
  assert.equal(eliteTier(86), 1);
  assert.equal(eliteTier(89), 1);
  assert.equal(eliteTier(90), 2);
  assert.equal(eliteTier(99), 2);
});
