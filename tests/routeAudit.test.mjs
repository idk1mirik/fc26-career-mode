// Аудит маршрутов: каждый API-маршрут либо проверяет, кто делает запрос (lib/actor.ts / lib/roomGuard.ts),
// либо явно перечислен ниже с причиной. Новый маршрут без охранника ломает этот тест — так «всё, что есть
// в одиночной игре, работает и в комнате» не теряется при будущих изменениях.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const GUARDS = ["guardClub", "guardMember", "blockRoomSeason", "resolveActor"];

// Маршрут → почему охранник не нужен
const ALLOW = {
  "api/awards": "публичные награды сезона", "api/calendar": "публичный календарь", "api/clubs": "публичный список клубов",
  "api/competitions": "публичный список турниров", "api/competitions/due": "публичное расписание ближайших событий",
  "api/contracts/free-agents": "публичный список свободных агентов", "api/cup/current-round": "публичная сетка кубка",
  "api/fixtures": "публичные матчи", "api/health": "проверка живости", "api/history": "публичная история",
  "api/leaders": "публичные лидеры", "api/league-leaders": "публичные лидеры", "api/leagues": "публичный список лиг",
  "api/match/live/change": "чистый расчёт без записи в БД; результат комнаты считает сервер",
  "api/match/live/finish": "чистый расчёт без записи в БД; результат комнаты считает сервер",
  "api/news": "публичные новости", "api/player-status": "публичные травмы и дисквалификации", "api/players": "публичные данные игроков",
  "api/search": "публичный поиск", "api/season-stats": "публичная статистика", "api/season": "создание сезона и чтение сезона по id/коду",
  "api/season/recalibrate-budget": "отключён, ничего не делает", "api/standings": "публичная таблица",
  "api/transfers/history": "публичная история трансферов", "api/transfers/listings": "публичный рынок лотов",
  "contracts/negotiate": "реэкспорт охраняемого api/contracts/negotiate", "contracts/backfill": "реэкспорт охраняемого api/contracts/backfill",
  "contracts/tick": "реэкспорт охраняемого api/contracts/tick", "contracts/api/transfers/market": "реэкспорт охраняемого api/transfers/market",
};

function routes(dir, acc = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === "node_modules" || e.name === ".next") continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) routes(p, acc);
    else if (e.name === "route.ts") acc.push(p);
  }
  return acc;
}
const rel = p => path.relative(path.join(ROOT, "app"), p).replace(/\\/g, "/").replace(/\/route\.ts$/, "");

test("каждый API-маршрут проверяет актора или явно разрешён", () => {
  const missing = [];
  for (const file of routes(path.join(ROOT, "app"))) {
    const name = rel(file);
    if (name.startsWith("api/rooms")) continue;                                   // свои проверки: requireUser/requireMember
    const src = fs.readFileSync(file, "utf8");
    if (GUARDS.some(g => src.includes(g))) continue;
    if (name in ALLOW) continue;
    missing.push(name);
  }
  assert.deepEqual(missing, [], `Маршруты без проверки клуба/комнаты: ${missing.join(", ")}.\n` +
    "Добавь guardClub/guardMember/blockRoomSeason из lib/actor.ts или lib/roomGuard.ts либо внеси маршрут в ALLOW с причиной.");
});

test("список разрешённых без охранника не устарел", () => {
  const existing = new Set(routes(path.join(ROOT, "app")).map(rel));
  const stale = Object.keys(ALLOW).filter(n => !existing.has(n));
  assert.deepEqual(stale, [], `Маршрутов уже нет: ${stale.join(", ")}`);
});

test("маршруты комнат не доверяют клиенту: каждый проверяет пользователя по токену", () => {
  for (const file of routes(path.join(ROOT, "app/api/rooms"))) {
    const src = fs.readFileSync(file, "utf8");
    if (rel(file) === "api/rooms/[code]" || rel(file) === "api/rooms/public") continue;   // публичные данные: предпросмотр комнаты и список открытых комнат
    assert.ok(src.includes("requireUser"), `${rel(file)} не вызывает requireUser`);
  }
});
