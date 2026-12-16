import test from "node:test";
import assert from "node:assert/strict";
import { UI, uiTheme } from "../constants/uiTokens.ts";
import { getRoom } from "../lib/i18nRoom.ts";

test("токены: у всех трёх тем одинаковый набор полей и ни одно не пустое", () => {
  const keys = Object.keys(UI.classic).sort();
  for (const th of ["aurora", "maleficent"]) assert.deepEqual(Object.keys(UI[th]).sort(), keys);
  for (const th of Object.keys(UI)) for (const k of keys) assert.ok(UI[th][k] !== "" && UI[th][k] != null, `${th}.${k}`);
});
test("uiTheme: неизвестное значение → classic", () => {
  assert.equal(uiTheme("aurora"), "aurora");
  assert.equal(uiTheme("maleficent"), "maleficent");
  assert.equal(uiTheme("whatever"), "classic");
  assert.equal(uiTheme(undefined), "classic");
});
test("новые тексты комнаты: приглашение, итоги, выбор — на обоих языках", () => {
  for (const loc of ["en", "ru"]) {
    const t = getRoom(loc);
    assert.ok(t.invite.shareText("ABC123").includes("ABC123"));
    assert.ok(t.summary.place(2).length > 0);
    assert.ok(t.picker.freeCount(3, 20).includes("3"));
    assert.ok(t.picker.rolled("Arsenal").includes("Arsenal"));
  }
  assert.match(getRoom("ru").summary.title, /[а-яё]/i);
  assert.match(getRoom("ru").invite.link, /[а-яё]/i);
});
