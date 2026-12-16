import test from "node:test";
import assert from "node:assert/strict";
import { qrMatrix } from "../lib/qr.ts";

const URL_SAMPLE = "https://fc26.example.com/multiplayer/ABC123";

test("QR: размер матрицы соответствует версии (17 + 4·v)", () => {
  assert.equal(qrMatrix("A").length, 21);                    // версия 1
  assert.equal(qrMatrix("x".repeat(20)).length, 25);         // версия 2
  assert.equal(qrMatrix("x".repeat(40)).length, 29);         // версия 3
  assert.equal(qrMatrix(URL_SAMPLE).length, 33);             // версия 4
  assert.equal(qrMatrix("x".repeat(100)).length, 41);        // версия 6
});

test("QR: слишком длинный текст — null, а не мусор", () => {
  assert.equal(qrMatrix("x".repeat(200)), null);
});

test("QR: результат детерминирован", () => {
  assert.deepEqual(qrMatrix(URL_SAMPLE), qrMatrix(URL_SAMPLE));
});

test("QR: поисковые квадраты в трёх углах и полосы синхронизации", () => {
  const m = qrMatrix(URL_SAMPLE); const n = m.length;
  const finderOk = (ox, oy) => {
    for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) {
      const edge = x === 0 || y === 0 || x === 6 || y === 6, core = x >= 2 && x <= 4 && y >= 2 && y <= 4;
      if (m[oy + y][ox + x] !== (edge || core)) return false;
    }
    return true;
  };
  assert.ok(finderOk(0, 0) && finderOk(n - 7, 0) && finderOk(0, n - 7));
  for (let i = 8; i < n - 8; i++) { assert.equal(m[6][i], i % 2 === 0); assert.equal(m[i][6], i % 2 === 0); }
});

test("QR: кириллица кодируется (UTF-8)", () => {
  assert.ok(qrMatrix("Привет, комната!"));
});
