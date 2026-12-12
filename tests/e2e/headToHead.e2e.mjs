// Личные встречи на настоящих маршрутах: лига и кубки нескольких сезонов одной карьеры, охранник клуба в комнате.
import test from "node:test";
import assert from "node:assert/strict";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test-secret";
import { bootRoutes } from "./harness.mjs";
import { db, resetDb } from "../fakeSupabase.mjs";
import { clearActorCache } from "@/lib/actor";
import { loadH2H } from "@/lib/headToHead";
import * as h2h from "../../app/api/head-to-head/route.ts";

const fx = (season_id, matchday, home_club, away_club, home_goals, away_goals, played = true) => ({ season_id, matchday, home_club, away_club, home_goals, away_goals, played });
const cf = (competition_id, round, round_name, home_club, away_club, home_goals, away_goals, winner_club, extra = {}) => ({ competition_id, round, round_name, home_club, away_club, home_goals, away_goals, winner_club, played: true, is_bye: false, ...extra });

function seed() {
  db.set("seasons", [
    { id: "s1", career_id: "c1", season_num: 1, is_multi: false }, { id: "s2", career_id: "c1", season_num: 2, is_multi: false },
    { id: "other", career_id: "c2", season_num: 1, is_multi: false },
  ]);
  db.set("fixtures", [
    fx("s1", 3, "Everton", "Arsenal", 2, 1), fx("s1", 20, "Arsenal", "Everton", 0, 0), fx("s2", 5, "Arsenal", "Everton", 3, 1),
    fx("s2", 22, "Everton", "Arsenal", 1, 0, false),
    fx("s1", 4, "Everton", "Chelsea", 5, 0),
    fx("other", 3, "Everton", "Arsenal", 9, 0),
  ]);
  db.set("competitions", [{ id: "cup1", season_id: "s1", name: "FA Cup" }, { id: "cup2", season_id: "s2", name: "League Cup" }, { id: "cupX", season_id: "other", name: "FA Cup" }]);
  db.set("cup_fixtures", [
    cf("cup1", 3, "Quarter-final", "Arsenal", "Everton", 1, 1, "Everton"),
    cf("cup2", 2, "Round of 16", "Everton", "Arsenal", 0, 2, "Arsenal"),
    cf("cup2", 1, "Round of 32", "Arsenal", "Arsenal", 0, 0, "Arsenal", { is_bye: true }),
    cf("cupX", 1, "Final", "Everton", "Arsenal", 7, 0, "Everton"),
  ]);
}

test("личные встречи: лига и кубки всех сезонов карьеры, чужая карьера и несыгранные не считаются, порядок по времени", async () => {
  await bootRoutes(); resetDb(); seed();
  const s = await loadH2H("s2", "Everton", "Arsenal");
  assert.equal(s.played, 5, JSON.stringify(s.last.map(m => `${m.competition} ${m.homeGoals}-${m.awayGoals}`)));
  assert.deepEqual([s.wins, s.draws, s.losses], [2, 1, 2]);
  assert.equal(s.gf, 2 + 0 + 1 + 1 + 0); assert.equal(s.ga, 1 + 0 + 3 + 1 + 2);
  assert.equal(s.last[0].competition, "League Cup", "самая новая встреча — первой");
  assert.equal(s.last[0].seasonNum, 2);
  assert.ok(s.last.some(m => m.penalties && m.result === "W"));
  assert.deepEqual(s.streak, { kind: "L", n: 2 });
  const rev = await loadH2H("s1", "Arsenal", "Everton");
  assert.equal(rev.played, 5);
  assert.equal(rev.wins, s.losses); assert.equal(rev.losses, s.wins);
  assert.equal((await loadH2H("s1", "Everton", "Нет такого")).played, 0);
});

test("маршрут: нужны все параметры; в сезоне комнаты — только свой клуб", async () => {
  await bootRoutes(); resetDb(); clearActorCache(); seed();
  const url = q => new Request(`http://x/api?${new URLSearchParams(q)}`);
  assert.equal((await h2h.GET(url({ seasonId: "s2" }))).status, 400);
  assert.equal((await h2h.GET(url({ seasonId: "s2", clubId: "Everton", opponent: "Arsenal" }))).status, 200);

  db.get("seasons").find(s => s.id === "s2").is_multi = true;
  clearActorCache();   // признак комнаты в жизни не меняется после создания сезона; в тесте переключаем вручную
  db.set("rooms", [{ id: "r", code: "ABC234", host_user_id: "u1", status: "playing", season_id: "s2" }]);
  db.set("room_members", [{ id: "m1", room_id: "r", user_id: "u1", nick: "a", club_id: "Everton" }, { id: "m2", room_id: "r", user_id: "u2", nick: "b", club_id: "Arsenal" }]);
  const as = (user, club) => h2h.GET(new Request(`http://x/api?${new URLSearchParams({ seasonId: "s2", clubId: club, opponent: club === "Everton" ? "Arsenal" : "Everton" })}`, { headers: { authorization: `Bearer user:${user}` } }));
  assert.equal((await as("u1", "Everton")).status, 200);
  assert.equal((await as("u1", "Arsenal")).status, 403, "чужой клуб");
  assert.equal((await as("u2", "Arsenal")).status, 200);
});
