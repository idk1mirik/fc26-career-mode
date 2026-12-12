import test from "node:test";
import assert from "node:assert/strict";
import { detectAlerts } from "@/lib/turnAlerts";

const mem = (id, club, ready = false, nick = id) => ({ id, nick, clubId: club, tickReady: ready });
const snap = (over = {}) => ({
  tickNo: 0, tickState: "idle", seasonFinished: false, meId: "me", involved: null, liveInvolved: null,
  members: [mem("me", "Everton"), mem("a", "Arsenal"), mem("b", "Chelsea")], ...over,
});
const kinds = (p, n) => detectAlerts(p, n).map(a => a.kind);

test("первый снимок — не событие; без изменений тишина", () => {
  assert.deepEqual(detectAlerts(null, snap()), []);
  assert.deepEqual(kinds(snap(), snap()), []);
});

test("ход сыгран: номер хода вырос", () => {
  const a = detectAlerts(snap({ tickNo: 3 }), snap({ tickNo: 4 }));
  assert.deepEqual(a, [{ kind: "round_played", n: 4 }]);
});

test("перерыв: только тому, у кого в нём матч", () => {
  const prev = snap({ tickState: "running" });
  const next = snap({ tickState: "halftime", liveInvolved: ["everton", "arsenal"] });
  assert.deepEqual(kinds(prev, next), ["halftime"]);
  assert.deepEqual(kinds(prev, snap({ tickState: "halftime", liveInvolved: ["chelsea"] })), [], "в моём матче перерыва нет");
  assert.deepEqual(kinds(snap({ tickState: "halftime", liveInvolved: ["everton"] }), snap({ tickState: "halftime", liveInvolved: ["everton"] })), [], "повторно не сообщаем");
});

test("все ждут тебя: сообщаем один раз, когда остальные с матчем готовы, а ты нет", () => {
  const before = snap({ members: [mem("me", "Everton"), mem("a", "Arsenal", true), mem("b", "Chelsea", false)] });
  const after = snap({ members: [mem("me", "Everton"), mem("a", "Arsenal", true), mem("b", "Chelsea", true)] });
  assert.deepEqual(kinds(before, after), ["waiting_on_you"]);
  assert.deepEqual(kinds(after, after), [], "не повторяется");
  const iAmReady = snap({ members: [mem("me", "Everton", true), mem("a", "Arsenal", true), mem("b", "Chelsea", true)] });
  assert.deepEqual(kinds(before, iAmReady), [], "я уже готов");
});

test("менеджеры без матча не считаются: ждут тебя, когда готовы только те, у кого матч есть", () => {
  const involved = ["everton", "arsenal"];
  const before = snap({ involved, members: [mem("me", "Everton"), mem("a", "Arsenal", false), mem("b", "Chelsea", false)] });
  const after = snap({ involved, members: [mem("me", "Everton"), mem("a", "Arsenal", true), mem("b", "Chelsea", false)] });
  assert.deepEqual(kinds(before, after), ["waiting_on_you"]);
  // у меня самого нет матча — меня не ждут
  const noMatch = snap({ involved: ["arsenal", "chelsea"], members: [mem("me", "Everton"), mem("a", "Arsenal", true), mem("b", "Chelsea", true)] });
  assert.deepEqual(kinds(snap({ involved: ["arsenal", "chelsea"] }), noMatch), []);
});

test("сезон завершён и новый игрок в комнате", () => {
  assert.deepEqual(kinds(snap(), snap({ seasonFinished: true })), ["season_finished"]);
  const a = detectAlerts(snap(), snap({ members: [mem("me", "Everton"), mem("a", "Arsenal"), mem("b", "Chelsea"), mem("n", "Fulham", false, "Новичок")] }));
  assert.deepEqual(a, [{ kind: "new_player", nick: "Новичок" }]);
});
