import test from "node:test";
import assert from "node:assert/strict";
import { localizeApiError } from "../lib/apiErrors.ts";

test("русский: известные сообщения сервера переводятся", () => {
  assert.equal(localizeApiError("Transfer window is closed", "ru"), "Трансферное окно закрыто");
  assert.equal(localizeApiError("Insufficient budget", "ru"), "Недостаточно бюджета");
  assert.equal(localizeApiError("Request failed (503)", "ru"), "Запрос не удался (503)");
});
test("английский и неизвестные сообщения остаются как есть", () => {
  assert.equal(localizeApiError("Insufficient budget", "en"), "Insufficient budget");
  assert.equal(localizeApiError("Something brand new", "ru"), "Something brand new");
});
test("пустое значение — undefined (срабатывает запасной текст страницы)", () => {
  assert.equal(localizeApiError(undefined, "ru"), undefined);
  assert.equal(localizeApiError("", "ru"), undefined);
  assert.equal(localizeApiError(42, "ru"), undefined);
});
