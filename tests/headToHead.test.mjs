import test from "node:test";
import assert from "node:assert/strict";
import { summarizeH2H } from "@/lib/headToHead";

const m = (home, away, hg, ag, result, extra = {}) => ({ seasonNum: 1, competition: "League", round: null, home, away, homeGoals: hg, awayGoals: ag, result, penalties: false, ...extra });

test("сводка личных встреч: счёт, голы, лучшая победа и худшее поражение, текущая серия", () => {
  const list = [m("A", "B", 1, 1, "D"), m("B", "A", 0, 3, "W"), m("A", "B", 0, 2, "L"), m("B", "A", 1, 4, "W"), m("A", "B", 2, 0, "W")];
  const s = summarizeH2H("A", "B", list);
  assert.deepEqual([s.played, s.wins, s.draws, s.losses], [5, 3, 1, 1]);
  assert.equal(s.gf, 1 + 3 + 0 + 4 + 2); assert.equal(s.ga, 1 + 0 + 2 + 1 + 0);
  assert.deepEqual(s.streak, { kind: "W", n: 2 });
  assert.equal(s.last.length, 5);
  assert.equal(s.last[0].home, "A", "новые встречи первыми");
  assert.equal(s.biggestWin.homeGoals + s.biggestWin.awayGoals > 0, true);
  assert.equal(s.biggestLoss.homeGoals, 0); assert.equal(s.biggestLoss.awayGoals, 2);
});

test("пустая история и регистр названий клубов", () => {
  const e = summarizeH2H("A", "B", []);
  assert.deepEqual([e.played, e.streak, e.biggestWin, e.last.length], [0, null, null, 0]);
  const s = summarizeH2H("everton", "Arsenal", [m("Everton", "Arsenal", 3, 1, "W")]);
  assert.equal(s.gf, 3); assert.equal(s.ga, 1);
});

test("кубок: пенальти считается результатом, голы — только основное время", () => {
  const s = summarizeH2H("A", "B", [m("A", "B", 1, 1, "W", { competition: "Cup", penalties: true })]);
  assert.deepEqual([s.wins, s.draws, s.gf, s.ga], [1, 0, 1, 1]);
  assert.equal(s.biggestWin, null, "победа по пенальти не может быть крупнейшей");
});
