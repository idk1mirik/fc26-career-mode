// scripts/check-multiplayer.mjs — проверяет, что все файлы мультиплеера на месте и совпадают с ожидаемой версией.
// Запуск из корня проекта:  node scripts/check-multiplayer.mjs
// Окончания строк (CRLF/LF) не важны. Если файл ты правил сам, он попадёт в «отличается» — это нормально, просто посмотри его.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const manifest = JSON.parse(fs.readFileSync(path.join(here, "multiplayer-manifest.json"), "utf8"));

const missing = [], different = [];
for (const [rel, expected] of Object.entries(manifest)) {
  const file = path.join(root, rel);
  if (!fs.existsSync(file)) { missing.push(rel); continue; }
  const content = fs.readFileSync(file).toString("latin1").replace(/\r\n/g, "\n");
  const hash = crypto.createHash("sha256").update(Buffer.from(content, "latin1")).digest("hex");
  if (hash !== expected) different.push(rel);
}
// Файлы, которые больше не нужны: при распаковке архива они не удаляются сами — их надо удалить вручную
const OBSOLETE = ["app/api/rooms/[code]/tour/expire/route.ts"];
const stale = OBSOLETE.filter(rel => fs.existsSync(path.join(root, rel)));
const total = Object.keys(manifest).length;
console.log(`Проверено файлов: ${total}. На месте и совпадают: ${total - missing.length - different.length}.`);
if (missing.length) console.log(`\nНЕТ ФАЙЛОВ (${missing.length}):\n  ` + missing.join("\n  "));
if (different.length) console.log(`\nОТЛИЧАЮТСЯ от ожидаемой версии (${different.length}):\n  ` + different.join("\n  "));
if (stale.length) console.log(`\nУДАЛИ ВРУЧНУЮ (устарели, таймера в игре больше нет):\n  ` + stale.join("\n  "));
if (!missing.length && !different.length && !stale.length) { console.log("\nВсё в порядке: все файлы мультиплеера на месте."); process.exit(0); }
if (!missing.length && !different.length) process.exit(1);
console.log("\nЧто делать: распакуй fc26_multiplayer_ALL.zip в папку проекта с заменой ВСЕХ файлов («Заменить»/«Replace all»), затем запусти проверку ещё раз.");
process.exit(1);
