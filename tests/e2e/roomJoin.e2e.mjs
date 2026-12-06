// Вход в комнату в любой момент (начало, середина, конец сезона), случайные клубы, настройки комнаты.
import test from "node:test";
import assert from "node:assert/strict";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test-secret";
import { bootRoutes } from "./harness.mjs";
import { db, resetDb } from "../fakeSupabase.mjs";
import { clearActorCache } from "@/lib/actor";
import { runRoomTick } from "@/lib/roomTick";
import * as join from "../../app/api/rooms/[code]/join/route.ts";
import * as leagueRoute from "../../app/api/rooms/[code]/league/route.ts";
import * as randomRoute from "../../app/api/rooms/[code]/club/random/route.ts";
import * as settings from "../../app/api/rooms/[code]/settings/route.ts";
import * as start from "../../app/api/rooms/[code]/start/route.ts";
import * as stateRoute from "../../app/api/rooms/[code]/state/route.ts";
import leagues from "@/data/leagues.json";

const PL = leagues.find(l => l.name === "Premier League");
const TINY = leagues.find(l => l.clubs.length === 4);
const lower = s => String(s).toLowerCase();
const call = (route, user, body) => route.POST(new Request("http://x/api", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer user:${user}` }, body: JSON.stringify(body ?? {}) }), { params: Promise.resolve({ code: "ABC234" }) });
const getState = user => stateRoute.GET(new Request("http://x/api", { headers: { authorization: `Bearer user:${user}` } }), { params: Promise.resolve({ code: "ABC234" }) });
const room = () => db.get("rooms")[0];
const members = () => db.get("room_members").filter(m => m.room_id === "room1");

async function make({ league = PL, status = "playing", clubs = ["Everton", "Arsenal"], extra = {} } = {}) {
  await bootRoutes(); resetDb(); clearActorCache();
  let seasonId = null;
  if (status !== "lobby") ({ seasonId } = await (await fetch("/api/season", { method: "POST", body: JSON.stringify({ leagueId: league.id, clubId: clubs[0] ?? league.clubs[0].name, roomCode: "ABC234", isMulti: true }) })).json());
  db.set("rooms", [{ id: "room1", code: "ABC234", host_user_id: "u1", league_id: league.id, max_players: league.clubs.length, status, season_id: seasonId, tick_state: "idle", tick_no: 0, tick_seconds: 120, season_finished: false, live_seconds: 0, live: null, random_clubs: false, ...extra }]);
  db.set("room_members", clubs.map((c, i) => ({ id: "m" + (i + 1), room_id: "room1", user_id: "u" + (i + 1), nick: "Игрок" + (i + 1), club_id: c, ready: true, tick_ready: false, next_room_code: null })));
  return seasonId;
}
const clubsOf = () => members().map(m => m.club_id);

test("вход в середине сезона: новичок получает случайный свободный клуб и сразу участвует в ходах", { timeout: 200000 }, async () => {
  await make();
  for (let i = 0; i < 3; i++) assert.ok((await runRoomTick(room())).ok);
  const r = await call(join, "u3", { nick: "Новичок" });
  assert.equal(r.status, 200, JSON.stringify(await r.clone().json()));
  const m = members().find(x => x.user_id === "u3");
  assert.ok(m.club_id, "клуб не назначен");
  assert.ok(PL.clubs.some(c => c.name === m.club_id), "клуб не из лиги комнаты");
  assert.ok(![ "Everton", "Arsenal" ].includes(m.club_id), "достался занятый клуб");
  assert.ok(db.get("room_messages").some(x => x.kind === "system" && JSON.parse(x.body).e === "join" && JSON.parse(x.body).n === "Новичок"));
  assert.ok(Array.isArray(room().next_involved), "не пересчитано, кто играет дальше");

  const st = await (await getState("u3")).json();
  assert.equal(st.room.status, "playing");
  assert.ok(st.room.matchday >= 1 && st.room.seasonNum === 1);
  assert.equal(st.members.find(x => x.id === st.me.memberId).clubId, m.club_id);

  // клуб новичка теперь «человеческий»: ход считает его состав, усталость пишется и ему
  let involved = false;
  for (let i = 0; i < 12 && !involved; i++) {
    assert.ok((await runRoomTick(room())).ok);
    involved = (db.get("player_fitness") ?? []).some(f => lower(f.club_id) === lower(m.club_id));
  }
  assert.ok(involved, "клуб новичка не считается человеческим в ходах");
});

test("вход в начале и в конце сезона", { timeout: 200000 }, async () => {
  await make();                                   // начало: ни одного хода
  assert.equal((await call(join, "u3", { nick: "Ранний" })).status, 200);
  assert.ok(members().find(x => x.user_id === "u3").club_id);

  await make();                                   // конец: сезон закончен, комната ждёт нового сезона
  room().season_finished = true;
  assert.equal((await call(join, "u3", { nick: "Поздний" })).status, 200);
  assert.ok(members().find(x => x.user_id === "u3").club_id);
});

test("одновременный вход нескольких игроков: у всех разные клубы", { timeout: 200000 }, async () => {
  await make();
  const res = await Promise.all(["u3", "u4", "u5", "u6", "u7"].map((u, i) => call(join, u, { nick: "Гость" + i })));
  assert.deepEqual(res.map(r => r.status), [200, 200, 200, 200, 200]);
  const clubs = clubsOf();
  assert.equal(clubs.length, 7);
  assert.equal(new Set(clubs.map(lower)).size, 7, "двум игрокам достался один клуб: " + clubs.join(", "));
});

test("свободных клубов нет: войти в идущую игру нельзя, запись игрока не остаётся", { timeout: 200000 }, async () => {
  const names = TINY.clubs.map(c => c.name);
  await make({ league: TINY, clubs: names.slice(0, 3) });
  assert.equal((await call(join, "u4", { nick: "Четвёртый" })).status, 200);
  const full = await call(join, "u5", { nick: "Пятый" });
  assert.equal(full.status, 409);
  assert.equal((await full.json()).error, "room_full");
  assert.equal(members().length, 4);
  assert.ok(!members().some(m => m.nick === "Пятый"));
});

test("вход закрыт, когда комната запускается или уже перешла на новый сезон; ник уникален", { timeout: 200000 }, async () => {
  await make();
  assert.equal((await call(join, "u3", { nick: "игрок1" })).status, 409);       // ник занят (без учёта регистра в БД; здесь проверка кода ника)
  for (const status of ["starting", "rolled", "closed"]) {
    room().status = status;
    const r = await call(join, "u3", { nick: "Опоздавший" });
    assert.ok([409, 404].includes(r.status), `${status}: ${r.status}`);
    assert.equal(members().length, 2);
  }
});

test("случайные клубы в лобби: выключено — клуба нет; включено — каждому вошедшему случайный свободный; смена лиги раздаёт заново", { timeout: 200000 }, async () => {
  await make({ status: "lobby", clubs: [null] });
  members()[0].club_id = null;
  await call(join, "u2", { nick: "Второй" });
  assert.ok(members().find(m => m.user_id === "u2").club_id == null, "в обычном режиме клуб назначаться не должен");

  assert.equal((await call(settings, "u2", { randomClubs: true })).status, 403, "настройки может менять только хост");
  assert.equal((await call(settings, "u1", { randomClubs: true })).status, 200);
  assert.equal(room().random_clubs, true);
  assert.equal((await call(settings, "u1", { foo: 1 })).status, 400);

  await call(join, "u3", { nick: "Третий" });
  await call(join, "u4", { nick: "Четвёртый" });
  const got = members().filter(m => m.club_id);
  assert.equal(got.length, 2, "случайные клубы получили только вошедшие после включения режима");
  assert.ok(got.every(m => PL.clubs.some(c => c.name === m.club_id)));
  assert.notEqual(got[0].club_id, got[1].club_id);

  // смена лиги в режиме «случайные клубы»: клубы выдаются заново, у всех, из новой лиги
  const other = leagues.find(l => l.name === "EFL Championship");
  assert.equal((await call(leagueRoute, "u1", { leagueId: other.id })).status, 200);
  const after = members();
  assert.ok(after.every(m => m.club_id && other.clubs.some(c => c.name === m.club_id)), JSON.stringify(after.map(m => m.club_id)));
  assert.equal(new Set(after.map(m => lower(m.club_id))).size, after.length);
});

test("кнопка «случайный клуб»: даёт свободный клуб лиги, чужие не отбирает; только в лобби", { timeout: 200000 }, async () => {
  await make({ status: "lobby", clubs: ["Everton", "Arsenal"] });
  for (let i = 0; i < 10; i++) {
    const r = await call(randomRoute, "u1", {});
    assert.equal(r.status, 200);
    const club = (await r.json()).club;
    assert.ok(PL.clubs.some(c => c.name === club));
    assert.notEqual(lower(club), "arsenal", "отобрали клуб другого игрока");
  }
  room().league_id = null;
  assert.equal((await call(randomRoute, "u1", {})).status, 409);
  room().league_id = PL.id; room().status = "playing";
  assert.equal((await call(randomRoute, "u1", {})).status, 409, "в идущей игре клуб менять нельзя");
});

test("старт с режимом «случайные клубы»: у кого клуба нет — получает случайный; без режима — отказ", { timeout: 200000 }, async () => {
  await make({ status: "lobby", clubs: ["Everton", null, null] });
  room().random_clubs = false;
  const denied = await call(start, "u1", {});
  assert.equal(denied.status, 409);
  assert.equal((await denied.json()).error, "start_no_club");

  room().random_clubs = true;
  members().forEach(m => { m.ready = true; });
  const ok = await call(start, "u1", {});
  assert.equal(ok.status, 200, JSON.stringify(await ok.clone().json()));
  assert.equal(room().status, "playing");
  assert.ok(members().every(m => m.club_id));
  assert.equal(new Set(clubsOf().map(lower)).size, 3);
});
