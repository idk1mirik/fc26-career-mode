// Защита от «тихих» замедлений: на настоящей базе каждый запрос идёт по сети, поэтому число запросов к одной таблице
// за ход должно быть ограничено. Раньше затухание интереса к игрокам делало ~220 последовательных запросов на менеджера
// (около 8 секунд на человека при 40 мс на запрос).
import test from "node:test";
import assert from "node:assert/strict";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test-secret";
import { bootRoutes } from "./harness.mjs";
import { db, resetDb, supabase } from "../fakeSupabase.mjs";
import { runRoomTick } from "@/lib/roomTick";
import leagues from "@/data/leagues.json";

const counts = {};
let counting = false;
const origFrom = supabase.from;
supabase.from = (t) => { if (counting) counts[t] = (counts[t] ?? 0) + 1; return origFrom(t); };

test("ход комнаты не делает сотни запросов к одной таблице", { timeout: 250000 }, async () => {
  await bootRoutes(); resetDb();
  const L = leagues.find(l => l.name === "Premier League");
  const { seasonId } = await (await fetch("/api/season", { method: "POST", body: JSON.stringify({ leagueId: L.id, clubId: "Everton", roomCode: "ABC234", isMulti: true }) })).json();
  db.set("rooms", [{ id: "room1", code: "ABC234", host_user_id: "u1", league_id: L.id, max_players: 20, status: "playing", season_id: seasonId, tick_state: "idle", tick_no: 0, tick_seconds: 120, season_finished: false, live_seconds: 0, live: null }]);
  db.set("room_members", ["Everton", "Arsenal", "Chelsea", "Liverpool"].map((c, i) => ({ id: "m" + i, room_id: "room1", user_id: "u" + i, nick: "n" + i, club_id: c, ready: true, tick_ready: true })));
  for (let i = 0; i < 4; i++) await runRoomTick(db.get("rooms")[0]);   // состояние «разогрето»: есть интерес, статистика, предложения
  let worst = 0, worstTable = "";
  for (let i = 0; i < 3; i++) {
    for (const k of Object.keys(counts)) delete counts[k];
    counting = true;
    const r = await runRoomTick(db.get("rooms")[0]);
    counting = false;
    assert.ok(r.ok);
    const interest = counts.transfer_interest ?? 0;
    assert.ok(interest <= 60, `transfer_interest: ${interest} запросов за ход (4 человека) — вернулись последовательные записи по строкам?`);
    for (const [t, n] of Object.entries(counts)) if (t !== "player_season_stats" && n > worst) { worst = n; worstTable = t; }
  }
  assert.ok(worst <= 200, `слишком много запросов к ${worstTable}: ${worst}`);
});

test("затухание интереса даёт тот же результат, что и раньше: −12 к счёту, ниже 25 — строка удаляется", { timeout: 120000 }, async () => {
  const { runInterestTick } = await import("@/lib/transferInterestServer");
  await bootRoutes(); resetDb();
  const L = leagues.find(l => l.name === "Premier League");
  const { seasonId } = await (await fetch("/api/season", { method: "POST", body: JSON.stringify({ leagueId: L.id, clubId: "Everton" }) })).json();
  db.set("transfer_interest", [
    { id: "i1", season_id: seasonId, player_id: "p1", club: "Ghost FC", score: 70, level: "interested", updated_matchday: 1 },
    { id: "i2", season_id: seasonId, player_id: "p2", club: "Ghost FC", score: 30, level: "watching", updated_matchday: 1 },
    { id: "i3", season_id: seasonId, player_id: "p3", club: "Ghost FC", score: 45, level: "watching", updated_matchday: 1 },
  ]);
  await runInterestTick(seasonId, "Everton", 3, ["Everton"]);
  const rows = db.get("transfer_interest");
  const byId = Object.fromEntries(rows.map(r => [r.id, r]));
  assert.equal(byId.i1.score, 58, "70 − 12");
  assert.equal(byId.i1.updated_matchday, 3);
  assert.equal(byId.i3.score, 33, "45 − 12");
  assert.ok(!byId.i2, "30 − 12 < 25 — строка должна исчезнуть");
  assert.equal(byId.i1.club, "Ghost FC");
  assert.equal(byId.i1.player_id, "p1", "остальные поля строки должны сохраниться");
});
