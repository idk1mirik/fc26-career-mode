// Живые матчи комнаты: первый тайм → перерыв → приказы → второй тайм, на настоящих маршрутах и базе в памяти.
import test from "node:test";
import assert from "node:assert/strict";
process.env.SUPABASE_SERVICE_ROLE_KEY = "test-secret";
import { bootRoutes } from "./harness.mjs";
import { db, resetDb } from "../fakeSupabase.mjs";
import { clearActorCache } from "@/lib/actor";
import { runRoomTick } from "@/lib/roomTick";
import { finishLiveEvent } from "@/lib/roomLive";
import * as orders from "../../app/api/rooms/[code]/live/orders/route.ts";
import * as force from "../../app/api/rooms/[code]/tour/force/route.ts";
import * as stateRoute from "../../app/api/rooms/[code]/state/route.ts";
import leagues from "@/data/leagues.json";

const LEAGUE = leagues.find(l => l.name === "Premier League");
const A = "Everton";
const call = (route, user, body, method = "POST") => route[method](new Request("http://x/api", { method, headers: { "content-type": "application/json", authorization: `Bearer user:${user}` }, body: method === "GET" ? undefined : JSON.stringify(body ?? {}) }), { params: Promise.resolve({ code: "ABC234" }) });
const room = () => db.get("rooms")[0];
const nl = s => String(s).toLowerCase();

async function setup({ liveSeconds = 45 } = {}) {
  await bootRoutes(); resetDb(); clearActorCache();
  const { seasonId } = await (await fetch("/api/season", { method: "POST", body: JSON.stringify({ leagueId: LEAGUE.id, clubId: A, roomCode: "ABC234", isMulti: true }) })).json();
  // соперник Эвертона в 1 туре — второй человек: получаем матч человек против человека
  const fx = db.get("fixtures").find(f => f.matchday === 1 && (nl(f.home_club) === nl(A) || nl(f.away_club) === nl(A)));
  const B = nl(fx.home_club) === nl(A) ? fx.away_club : fx.home_club;
  db.set("rooms", [{ id: "room1", code: "ABC234", host_user_id: "u1", league_id: LEAGUE.id, max_players: 20, status: "playing", season_id: seasonId, tick_state: "idle", tick_no: 0, tick_seconds: 120, season_finished: false, live_seconds: liveSeconds, live: null, tick_deadline: new Date(Date.now() + 120000).toISOString() }]);
  db.set("room_members", [
    { id: "m1", room_id: "room1", user_id: "u1", nick: "Один", club_id: A, ready: true, tick_ready: true },
    { id: "m2", room_id: "room1", user_id: "u2", nick: "Два", club_id: B, ready: true, tick_ready: true },
  ]);
  return { seasonId, B };
}

// Играем ходы, пока не наступит перерыв тура лиги (кубковые события завершаем сразу)
async function toLeagueHalftime() {
  for (let i = 0; i < 15; i++) {
    const r = await runRoomTick(room());
    assert.ok(r.ok, JSON.stringify(r));
    if (r.kind === "live") {
      if (room().live.eventKind === "league") return;
      const f = await finishLiveEvent(room());
      assert.ok(f.ok, JSON.stringify(f));
    }
  }
  assert.fail("перерыв тура лиги не наступил");
}
const myMatch = B => room().live.matches.find(m => nl(m.home) === nl(B) || nl(m.away) === nl(B));
const sideOf = (m, club) => (nl(m.home) === nl(club) ? "home" : "away");

test("перерыв: первый тайм сыгран, матч человек против человека ждёт приказов, тур не сыгран", { timeout: 200000 }, async () => {
  const { B } = await setup();
  await toLeagueHalftime();
  const r = room();
  assert.equal(r.tick_state, "halftime");
  const m = myMatch(B);
  assert.deepEqual(m.humanClubs.map(nl).sort(), [nl(A), nl(B)].sort());
  assert.ok(m.state.events.every(e => e.minute <= 45), "в перерыве есть события второго тайма");
  assert.equal(m.view.homeOn.length, 11); assert.equal(m.view.awayOn.length, 11);
  assert.ok(m.view.homeBench.length >= 5 && m.view.awayBench.length >= 5);
  assert.ok(db.get("fixtures").filter(f => f.matchday === db.get("seasons")[0].matchday).every(f => !f.played), "матчи тура сыграны до конца перерыва");

  // клиент видит перерыв, но не приказы соперника
  const st = await (await call(stateRoute, "u2", null, "GET")).json();
  assert.equal(st.room.tickState, "halftime");
  assert.ok(st.room.live.matches.length >= 1);
  assert.deepEqual(Object.values(st.room.live.ready), [false, false]);
});

test("приказы: замена и тактика применяются во втором тайме, последний готовый запускает конец матча", { timeout: 200000 }, async () => {
  const { B } = await setup();
  await toLeagueHalftime();
  const m = myMatch(B);
  const sideA = sideOf(m, A);
  const on = sideA === "home" ? m.view.homeOn : m.view.awayOn, bench = sideA === "home" ? m.view.homeBench : m.view.awayBench;
  const out = on.find(p => p.position !== "GK"), inn = bench.find(p => p.position !== "GK");
  const tickBefore = room().tick_no;

  // чужаки и ошибки
  assert.equal((await call(orders, "u3", { ready: true })).status, 403);
  const bad = await call(orders, "u1", { subs: [{ outId: out.id, inId: "нет-такого" }], ready: false });
  assert.equal(bad.status, 400);
  assert.equal((await bad.json()).error, "bad_subs");

  const a = await call(orders, "u1", { tactic: "High Press", subs: [{ outId: out.id, inId: inn.id }], ready: true });
  assert.equal(a.status, 200);
  assert.equal((await a.json()).finished, false, "ход завершился, хотя соперник не готов");
  assert.equal(room().tick_state, "halftime");

  // соперник не видит приказов: в состоянии нет ни замен, ни тактики, ни таблицы приказов
  const seen = JSON.stringify(await (await call(stateRoute, "u2", null, "GET")).json());
  assert.ok(!seen.includes('"subs"') && !seen.includes('"orders"') && !seen.includes("High Press"), "приказы соперника видны в состоянии комнаты");
  const stB = await (await call(stateRoute, "u2", null, "GET")).json();
  assert.equal(Object.values(stB.room.live.ready).filter(Boolean).length, 1);

  const b = await call(orders, "u2", { ready: true });
  assert.equal((await b.json()).finished, true);

  assert.equal(room().tick_state, "idle");
  assert.equal(room().live, null);
  assert.equal(room().tick_no, tickBefore + 1);
  assert.equal((db.get("room_live_orders") ?? []).length, 0);
  const fx = db.get("fixtures").find(f => f.matchday === 1 && nl(f.home_club) === nl(m.home) && nl(f.away_club) === nl(m.away));
  assert.ok(fx.played, "матч не сыгран");
  const subs46 = (fx.events ?? []).filter(e => e.type === "substitution" && e.minute === 46);
  assert.ok(subs46.some(e => e.team === sideA && e.playerId === out.id && e.player2Id === inn.id), "заказанная замена не произошла на 46-й минуте");
  assert.ok(!subs46.some(e => e.team !== sideA), "у соперника без приказов не должно быть замен на перерыве");
  assert.equal(fx.home_goals, fx.events.filter(e => e.type === "goal" && e.team === "home").length, "счёт не совпадает с событиями");
  assert.equal(fx.away_goals, fx.events.filter(e => e.type === "goal" && e.team === "away").length);
  assert.equal(db.get("seasons")[0].matchday, 2);
});

test("перерыв без таймера: сам не заканчивается, хост может сыграть второй тайм без ожидания", { timeout: 200000 }, async () => {
  await setup();
  await toLeagueHalftime();
  room().tick_deadline = new Date(Date.now() - 3600_000).toISOString();     // «просроченный» дедлайн ничего не меняет
  assert.equal(room().tick_state, "halftime");
  const notHost = await call(force, "u2", {});
  assert.equal(notHost.status, 403);
  assert.equal(room().tick_state, "halftime");
  const before = room().tick_no;
  const [x, y] = await Promise.all([call(force, "u1", {}), call(force, "u1", {})]);
  assert.equal([x.status, y.status].filter(s => s === 200).length >= 1, true);
  assert.equal(room().tick_no, before + 1, "ход сыгран больше одного раза");
  assert.equal(room().tick_state, "idle");
  assert.ok(db.get("fixtures").filter(f => f.matchday === 1).every(f => f.played));
});

test("одновременная готовность обоих играет второй тайм ровно один раз", { timeout: 200000 }, async () => {
  await setup();
  await toLeagueHalftime();
  const before = room().tick_no;
  const [x, y] = await Promise.all([call(orders, "u1", { ready: true }), call(orders, "u2", { ready: true })]);
  assert.deepEqual([x.status, y.status], [200, 200]);
  assert.equal(room().tick_no, before + 1);
  assert.equal(db.get("seasons")[0].matchday, 2);
});

test("живые матчи выключены (0 секунд): ход играется сразу, как раньше", { timeout: 200000 }, async () => {
  await setup({ liveSeconds: 0 });
  for (let i = 0; i < 6; i++) { const r = await runRoomTick(room()); assert.ok(r.ok); assert.notEqual(r.kind, "live"); if (r.kind === "league") break; }
  assert.equal(room().tick_state, "idle");
  assert.equal(room().live, null);
});
