// Списки комнат (открытые / мои), передача хоста, кик в идущей игре, переключатель «открытая комната», уборка брошенных комнат.
import test from "node:test";
import assert from "node:assert/strict";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test-secret";
import { bootRoutes } from "./harness.mjs";
import { db, resetDb } from "../fakeSupabase.mjs";
import * as publicRoute from "../../app/api/rooms/public/route.ts";
import * as mineRoute from "../../app/api/rooms/mine/route.ts";
import * as hostRoute from "../../app/api/rooms/[code]/host/route.ts";
import * as kickRoute from "../../app/api/rooms/[code]/kick/route.ts";
import * as settings from "../../app/api/rooms/[code]/settings/route.ts";
import * as stateRoute from "../../app/api/rooms/[code]/state/route.ts";
import leagues from "@/data/leagues.json";

const PL = leagues.find(l => l.name === "Premier League");
const TINY = leagues.find(l => l.clubs.length === 4);
const ago = ms => new Date(Date.now() - ms).toISOString();
const H = 3600_000, D = 24 * H;
const post = (route, user, body, code = "ABC234") => route.POST(new Request("http://x/api", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer user:${user}` }, body: JSON.stringify(body ?? {}) }), { params: Promise.resolve({ code }) });
const getMine = user => mineRoute.GET(new Request("http://x/api", { headers: user ? { authorization: `Bearer user:${user}` } : {} }));
const getState = (user, code = "ABC234") => stateRoute.GET(new Request("http://x/api", { headers: { authorization: `Bearer user:${user}` } }), { params: Promise.resolve({ code }) });
const room = (id, code, extra = {}) => ({ id, code, host_user_id: "u1", league_id: PL.id, max_players: 20, status: "playing", season_id: null, tick_state: "idle", tick_no: 0, tick_seconds: 120, season_finished: false, live_seconds: 0, live: null, random_clubs: false, is_public: false, created_at: ago(H), ...extra });
const member = (id, roomId, user, nick, club, extra = {}) => ({ id, room_id: roomId, user_id: user, nick, club_id: club, ready: true, tick_ready: false, next_room_code: null, joined_at: ago(H), ...extra });

test("открытые комнаты: видны только открытые, идущие или в лобби, со свободными местами; есть лига, хост и число игроков", async () => {
  await bootRoutes(); resetDb();
  db.set("rooms", [
    room("r1", "OPEN11", { status: "lobby", is_public: true }),
    room("r2", "OPEN22", { is_public: true }),
    room("r3", "PRIV33", { is_public: false }),
    room("r4", "FULL44", { is_public: true, league_id: TINY.id, max_players: 4 }),
    room("r5", "DONE55", { is_public: true, status: "rolled" }),
    room("r6", "SHUT66", { is_public: true, status: "closed" }),
  ]);
  db.set("room_members", [
    member("m1", "r1", "u1", "Хост1", null), member("m2", "r1", "u2", "Гость", null),
    member("m3", "r2", "u1", "Хост2", "Everton"),
    member("m4", "r3", "u1", "Тайный", "Everton"),
    ...["a", "b", "c", "d"].map((x, i) => member("f" + x, "r4", i === 0 ? "u1" : "uf" + x, "Полный" + x, TINY.clubs[i].name)),
    member("m5", "r5", "u1", "Старый", "Everton"), member("m6", "r6", "u1", "Закрытый", "Everton"),
  ]);
  const res = await (await publicRoute.GET()).json();
  assert.deepEqual(res.rooms.map(r => r.code).sort(), ["OPEN11", "OPEN22"], "в списке не те комнаты: " + JSON.stringify(res.rooms.map(r => r.code)));
  const lobby = res.rooms.find(r => r.code === "OPEN11");
  assert.deepEqual([lobby.leagueName, lobby.players, lobby.maxPlayers, lobby.hostNick, lobby.status], ["Premier League", 2, 20, "Хост1", "lobby"]);
  assert.ok(!JSON.stringify(res).includes("u1"), "в публичном списке не должно быть идентификаторов пользователей");
});

test("уборка: забытое лобби старше суток и старые завершённые комнаты удаляются, свежие остаются", async () => {
  await bootRoutes(); resetDb();
  db.set("rooms", [
    room("old1", "OLD111", { status: "lobby", created_at: ago(2 * D) }),
    room("new1", "NEW111", { status: "lobby", created_at: ago(2 * H) }),
    room("old2", "OLD222", { status: "rolled", created_at: ago(8 * D) }),
    room("new2", "NEW222", { status: "rolled", created_at: ago(2 * D) }),
    room("play", "PLAY11", { status: "playing", created_at: ago(30 * D) }),      // идущая игра не удаляется, как бы давно ни началась
  ]);
  await publicRoute.GET();
  assert.deepEqual(db.get("rooms").map(r => r.code).sort(), ["NEW111", "NEW222", "PLAY11"]);
});

test("мои комнаты: только где я состою, без закрытых; у комнаты после нового сезона виден код новой", async () => {
  await bootRoutes(); resetDb();
  db.set("rooms", [room("a", "LOBBY1", { status: "lobby" }), room("b", "GAME22"), room("c", "OLD333", { status: "rolled", season_finished: true }), room("d", "SHUT44", { status: "closed" }), room("e", "NOTMIN", {})]);
  db.set("room_members", [
    member("m1", "a", "u1", "Я", null, { joined_at: ago(3 * H) }), member("m2", "b", "u1", "Я", "Everton", { joined_at: ago(2 * H) }),
    member("m3", "c", "u1", "Я", "Everton", { joined_at: ago(H), next_room_code: "NEXT55" }), member("m4", "d", "u1", "Я", "Everton"),
    member("m5", "e", "u2", "Другой", "Arsenal"),
  ]);
  assert.equal((await getMine(null)).status, 401);
  const mine = (await (await getMine("u1")).json()).rooms;
  assert.deepEqual(mine.map(r => r.code), ["OLD333", "GAME22", "LOBBY1"], "порядок: сначала самые свежие; закрытая и чужая не показываются");
  assert.equal(mine[0].nextRoomCode, "NEXT55");
  assert.equal(mine[1].clubId, "Everton");
  assert.deepEqual((await (await getMine("u2")).json()).rooms.map(r => r.code), ["NOTMIN"]);
  assert.deepEqual((await (await getMine("u9")).json()).rooms, []);
});

test("передача хоста: только хост, только участнику, в лобби и в игре; потом прежний хост — обычный игрок", async () => {
  await bootRoutes(); resetDb();
  db.set("rooms", [room("a", "ABC234")]);
  db.set("room_members", [member("m1", "a", "u1", "Один", "Everton"), member("m2", "a", "u2", "Два", "Arsenal")]);
  assert.equal((await post(hostRoute, "u2", { memberId: "m1" })).status, 403);
  assert.equal((await post(hostRoute, "u1", { memberId: "m1" })).status, 400, "себе передать нельзя");
  assert.equal((await post(hostRoute, "u1", { memberId: "нет" })).status, 404);
  assert.equal((await post(hostRoute, "u1", { memberId: "m2" })).status, 200);
  assert.equal(db.get("rooms")[0].host_user_id, "u2");
  assert.ok(db.get("room_messages").some(m => m.kind === "system" && JSON.parse(m.body).e === "host" && JSON.parse(m.body).n === "Два"));
  const st = await (await getState("u2")).json();
  assert.equal(st.me.isHost, true);
  assert.equal((await post(hostRoute, "u1", { memberId: "m2" })).status, 403, "прежний хост больше не хост");
  db.get("rooms")[0].status = "rolled";
  assert.equal((await post(hostRoute, "u2", { memberId: "m1" })).status, 409);
});

test("кик в идущей игре: пока ход не играется; после кика клуб снова ведёт ИИ; в перерыве нельзя", async () => {
  await bootRoutes(); resetDb();
  db.set("rooms", [room("a", "ABC234")]);
  db.set("room_members", [member("m1", "a", "u1", "Один", "Everton"), member("m2", "a", "u2", "Два", "Arsenal"), member("m3", "a", "u3", "Три", "Chelsea")]);
  assert.equal((await post(kickRoute, "u2", { memberId: "m3" })).status, 403);
  assert.equal((await post(kickRoute, "u1", { memberId: "m1" })).status, 400);
  db.get("rooms")[0].tick_state = "halftime";
  const busy = await post(kickRoute, "u1", { memberId: "m3" });
  assert.equal(busy.status, 409); assert.equal((await busy.json()).error, "tick_running");
  assert.equal(db.get("room_members").length, 3);
  db.get("rooms")[0].tick_state = "idle";
  assert.equal((await post(kickRoute, "u1", { memberId: "m3" })).status, 200);
  assert.deepEqual(db.get("room_members").map(m => m.club_id).sort(), ["Arsenal", "Everton"], "клуб исключённого не освободился");
  assert.equal((await getState("u3")).status, 403, "исключённый больше не участник");
  assert.ok(db.get("room_messages").some(m => JSON.parse(m.body).e === "kick" && JSON.parse(m.body).n === "Три"));
  // в лобби кик работает как раньше
  db.get("rooms")[0].status = "lobby";
  assert.equal((await post(kickRoute, "u1", { memberId: "m2" })).status, 200);
});

test("«открытая комната»: хост переключает в любой момент, остальные настройки — только в лобби", async () => {
  await bootRoutes(); resetDb();
  db.set("rooms", [room("a", "ABC234")]);
  db.set("room_members", [member("m1", "a", "u1", "Один", "Everton"), member("m2", "a", "u2", "Два", "Arsenal")]);
  assert.equal((await post(settings, "u2", { public: true })).status, 403);
  assert.equal((await post(settings, "u1", { public: true })).status, 200);
  assert.equal(db.get("rooms")[0].is_public, true);
  assert.equal((await (await getState("u2")).json()).room.isPublic, true);
  const lobbyOnly = await post(settings, "u1", { live: false });
  assert.equal(lobbyOnly.status, 409, "в идущей игре живые матчи не переключаются");
  assert.equal(db.get("rooms")[0].live_seconds, 0);
  assert.equal((await post(settings, "u1", { public: false })).status, 200);
  assert.equal(db.get("rooms")[0].is_public, false);
  db.get("rooms")[0].status = "lobby";
  assert.equal((await post(settings, "u1", { live: true })).status, 200);
  assert.equal(db.get("rooms")[0].live_seconds, 45);
});
