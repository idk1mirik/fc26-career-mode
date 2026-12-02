// Новый сезон в комнате: каждый игрок продолжает в своей лиге, игроки одной лиги — вместе, хост — кто выше в таблице.
import test from "node:test";
import assert from "node:assert/strict";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test-secret";
import { bootRoutes } from "./harness.mjs";
import { db, resetDb } from "../fakeSupabase.mjs";
import { clearActorCache } from "@/lib/actor";
import { rollRoomToNextSeason } from "@/lib/roomRollover";
import { runRoomTick } from "@/lib/roomTick";
import * as nextSeason from "../../app/api/rooms/[code]/next-season/route.ts";
import * as stateRoute from "../../app/api/rooms/[code]/state/route.ts";
import leagues from "@/data/leagues.json";

const LEAGUE = leagues.find(l => l.name === "EFL Championship");
const IDS = LEAGUE.clubs.map(c => c.id);
const UP = IDS[0], STAY = IDS[10], DOWN_HIGH = IDS[IDS.length - 2], DOWN_LOW = IDS[IDS.length - 1];

const call = (route, user, code) => route.POST(new Request("http://x/api", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer user:${user}` }, body: "{}" }), { params: Promise.resolve({ code }) });

async function finishedRoom({ finished = true } = {}) {
  await bootRoutes(); resetDb(); clearActorCache();
  const { seasonId } = await (await fetch("/api/season", { method: "POST", body: JSON.stringify({ leagueId: LEAGUE.id, clubId: UP, roomCode: "OLD234", isMulti: true }) })).json();
  // итоговая таблица = порядок клубов в списке лиги
  db.get("standings").forEach(r => { const i = IDS.findIndex(c => c.toLowerCase() === String(r.club_id).toLowerCase()); r.points = 100 - i; r.gf = 50 - i; r.ga = i; r.played = 46; });
  if (finished) db.get("seasons").find(s => s.id === seasonId).status = "finished";
  db.set("rooms", [{ id: "old", code: "OLD234", host_user_id: "u1", league_id: LEAGUE.id, max_players: IDS.length, status: "playing", season_id: seasonId, tick_state: "idle", tick_no: 40, tick_seconds: 120, season_finished: finished }]);
  db.set("room_members", [
    { id: "m1", room_id: "old", user_id: "u1", nick: "Верх", club_id: UP, ready: true, tick_ready: false, next_room_code: null },
    { id: "m2", room_id: "old", user_id: "u2", nick: "Середина", club_id: STAY, ready: true, tick_ready: false, next_room_code: null },
    { id: "m3", room_id: "old", user_id: "u3", nick: "НизНиже", club_id: DOWN_LOW, ready: true, tick_ready: false, next_room_code: null },
    { id: "m4", room_id: "old", user_id: "u4", nick: "НизВыше", club_id: DOWN_HIGH, ready: true, tick_ready: false, next_room_code: null },
  ]);
  return seasonId;
}

test("новый сезон: повышенный, оставшийся и вылетевшие расходятся по лигам; вылетевшие вместе, хост — кто был выше", { timeout: 280000 }, async () => {
  const oldSeasonId = await finishedRoom();
  const res = await rollRoomToNextSeason(db.get("rooms")[0]);
  assert.ok(res.ok, JSON.stringify(res));
  assert.equal(res.rooms.length, 3, "ожидали три новые комнаты: вверх, остался, вниз");

  const old = db.get("rooms").find(r => r.id === "old");
  assert.equal(old.status, "rolled");
  assert.equal(old.tick_state, "idle");
  const members = db.get("room_members").filter(m => m.room_id === "old");
  assert.ok(members.every(m => m.next_room_code), "не у всех участников есть код новой комнаты");

  const newRooms = db.get("rooms").filter(r => r.previous_room_id === "old");
  assert.equal(newRooms.length, 3);
  assert.ok(newRooms.every(r => r.status === "playing" && r.season_id && r.season_id !== oldSeasonId));

  const leagueOf = userId => {
    const m = db.get("room_members").find(x => x.room_id === "old" && x.user_id === userId);
    const room = newRooms.find(r => r.code === m.next_room_code);
    return db.get("seasons").find(s => s.id === room.season_id).league_name;
  };
  assert.equal(leagueOf("u1"), "Premier League", "верхний клуб должен подняться");
  assert.equal(leagueOf("u2"), "EFL Championship", "средний должен остаться");
  assert.equal(leagueOf("u3"), "EFL League One", "нижний должен вылететь");
  assert.equal(leagueOf("u4"), "EFL League One");

  // вылетевшие — в одной комнате, хост — тот, кто был выше в таблице
  const m3 = members.find(m => m.user_id === "u3"), m4 = members.find(m => m.user_id === "u4");
  assert.equal(m3.next_room_code, m4.next_room_code);
  const downRoom = newRooms.find(r => r.code === m3.next_room_code);
  assert.equal(downRoom.host_user_id, "u4");
  assert.equal(db.get("room_members").filter(m => m.room_id === downRoom.id).length, 2);
  assert.notEqual(members.find(m => m.user_id === "u1").next_room_code, m3.next_room_code);

  // каждый новый сезон — сезон комнаты, с календарём и таблицей, где есть клубы людей
  for (const room of newRooms) {
    const season = db.get("seasons").find(s => s.id === room.season_id);
    assert.equal(season.is_multi, true);
    assert.equal(season.room_code, room.code);
    assert.equal(season.season_num, 2);
    assert.ok(db.get("fixtures").some(f => f.season_id === season.id), "нет календаря");
    const humans = db.get("room_members").filter(m => m.room_id === room.id).map(m => m.club_id.toLowerCase());
    const table = db.get("standings").filter(s => s.season_id === season.id).map(s => String(s.club_id).toLowerCase());
    assert.ok(humans.every(c => table.includes(c)), `клуб человека отсутствует в таблице ${season.league_name}`);
  }

  // повторный запуск ничего не дублирует
  const again = await rollRoomToNextSeason(db.get("rooms").find(r => r.id === "old"));
  assert.equal(again.ok, false);
  assert.equal(db.get("rooms").filter(r => r.previous_room_id === "old").length, 3);
});

test("маршрут next-season: только завершённый сезон, участник получает код своей новой комнаты, повтор возвращает тот же", { timeout: 280000 }, async () => {
  await finishedRoom({ finished: false });
  const early = await call(nextSeason, "u1", "OLD234");
  assert.equal(early.status, 409);
  assert.equal((await early.json()).error, "season_not_finished");
  assert.equal((await call(nextSeason, "stranger", "OLD234")).status, 403);

  db.get("rooms")[0].season_finished = true;
  db.get("seasons")[0].status = "finished";
  const r1 = await call(nextSeason, "u1", "OLD234");
  assert.equal(r1.status, 200);
  const code1 = (await r1.json()).nextRoomCode;
  assert.match(code1, /^[A-Z0-9]{6}$/);
  const r2 = await call(nextSeason, "u1", "OLD234");
  assert.equal((await r2.json()).nextRoomCode, code1);
  const other = await (await call(nextSeason, "u3", "OLD234")).json();
  assert.notEqual(other.nextRoomCode, code1);

  // участник видит свою новую комнату в состоянии старой и может зайти в новую
  const st = await (await stateRoute.GET(new Request("http://x/api", { headers: { authorization: "Bearer user:u1" } }), { params: Promise.resolve({ code: "OLD234" }) })).json();
  assert.equal(st.room.status, "rolled");
  assert.equal(st.me.nextRoomCode, code1);
  const st2 = await (await stateRoute.GET(new Request("http://x/api", { headers: { authorization: "Bearer user:u1" } }), { params: Promise.resolve({ code: code1 }) })).json();
  assert.equal(st2.room.status, "playing");
  assert.equal(st2.members[0].nick, "Верх");

  // новый сезон играбелен общим ходом
  const newRoom = db.get("rooms").find(r => r.code === code1);
  const tick = await runRoomTick(newRoom);
  assert.ok(tick.ok, JSON.stringify(tick));
});
