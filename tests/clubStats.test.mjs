import test from "node:test";
import assert from "node:assert/strict";
import { buildClubStats } from "../lib/clubStats.ts";

const squad = (team, overalls, value = 1_000_000) => overalls.map(o => ({ team, overall: o, market_value: value }));

test("OVR клуба — среднее по лучшей одиннадцатке", () => {
  const players = squad("A", [90, 80, 70, 60, 60, 60, 60, 60, 60, 60, 60, 50, 40]);
  const a = buildClubStats(players).get("A");
  assert.equal(a.overall, Math.round((90 + 80 + 70 + 60 * 8) / 11));
});

test("игроки без клуба игнорируются, клубы считаются отдельно", () => {
  const m = buildClubStats([...squad("A", [80]), ...squad("B", [70]), { overall: 99 }]);
  assert.equal(m.size, 2);
  assert.equal(m.get("A").overall, 80);
  assert.equal(m.get("B").overall, 70);
});

test("бюджет не опускается ниже 5 млн и кратен 0,5 млн", () => {
  const poor = buildClubStats(squad("P", [60], 100)).get("P");
  assert.equal(poor.budget, 5_000_000);
  const rich = buildClubStats(squad("R", [85, 85, 85], 80_000_000)).get("R");
  assert.ok(rich.budget > 5_000_000 && rich.budget % 500_000 === 0);
});
