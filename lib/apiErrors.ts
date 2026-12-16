// lib/apiErrors.ts — перевод сообщений сервера на выбранный язык. Сервер отдаёт английский текст,
// клиент показывает его по-русски, если выбран русский. Неизвестные сообщения остаются как есть.
import { useCareerStore } from "@/app/store/careerStore";

const RU: Record<string, string> = {
  "Transfer window is closed": "Трансферное окно закрыто",
  "Player not found": "Игрок не найден",
  "Player already belongs to this club": "Игрок уже в этом клубе",
  "Insufficient budget": "Недостаточно бюджета",
  "Player was already signed by another club": "Игрока уже подписал другой клуб",
  "No buyback clause available for this player": "У этого игрока нет клаузулы обратного выкупа",
  "An auction needs at least two clubs": "Для аукциона нужно минимум два клуба",
  "The auction is already over": "Аукцион уже завершён",
  "Offer not found": "Предложение не найдено",
  "Offer is no longer active": "Предложение больше не действует",
  "Offer has expired": "Срок предложения истёк",
  "Price is already agreed": "Цена уже согласована",
  "Counter must be higher than the current offer": "Встречное предложение должно быть выше текущего",
  "Counter is unrealistic": "Встречное предложение нереалистично",
  "No more negotiation rounds": "Раунды переговоров закончились",
  "Unknown action": "Неизвестное действие",
  "This player is not in your squad": "Этого игрока нет в вашем составе",
  "No contract found for this player": "У игрока нет контракта",
  "Player is already out on loan elsewhere": "Игрок уже в аренде в другом клубе",
  "No other clubs available to loan to": "Нет клубов, куда можно отдать игрока в аренду",
  "Player is no longer at your club": "Игрок больше не в вашем клубе",
  "Listing not found": "Лот не найден",
  "Only the seller can cancel this listing": "Снять лот может только продавец",
  "Listing is no longer open": "Лот больше не активен",
  "Asking price must be positive": "Цена должна быть больше нуля",
  "Player is already listed": "Игрок уже выставлен на продажу",
  "Listing is no longer available": "Лот больше недоступен",
  "Listing was just bought by someone else": "Этот лот только что купил другой клуб",
  "No active loan found for this player under your club": "Для этого игрока нет активной аренды",
  "This player belongs to another human manager — loans between managers are not supported yet": "Игрок принадлежит другому менеджеру — аренда между менеджерами пока не поддерживается",
  "No unplayed match for your club": "У вашего клуба нет несыгранных матчей",
  "Bad match state": "Некорректное состояние матча",
  "Competition not found or finished": "Турнир не найден или уже завершён",
  "Competition not found": "Турнир не найден",
  "No fixtures for current round": "В текущем туре нет матчей",
  "Could not resolve knockout stage": "Не удалось определить стадию плей-офф",
  "League not found": "Лига не найдена",
  "Season not found": "Сезон не найден",
  "season not found": "Сезон не найден",
  "Contract not found": "Контракт не найден",
  "Terms changed after the player agreed — send a new offer first.": "Условия изменились после согласия игрока — сначала отправь новое предложение",
  "Prospect not found or already resolved": "Юниор не найден или уже обработан",
  "Missing required fields": "Не заполнены обязательные поля",
  "Negotiation failed": "Переговоры не удались",
  "Release failed": "Не удалось расторгнуть контракт",
  "Cup advance failed": "Не удалось продвинуть кубок",
  "Could not simulate matchday.": "Не удалось сыграть тур",
  "Failed": "Не удалось выполнить действие",
};

/** Переводит сообщение сервера. Язык по умолчанию берётся из настроек игры. */
export function localizeApiError(msg: unknown, locale?: string): string | undefined {
  if (typeof msg !== "string" || !msg) return undefined;
  const loc = locale ?? (typeof window !== "undefined" ? useCareerStore.getState().locale : "en");
  if (loc !== "ru") return msg;
  const text = msg.trim();
  if (RU[text]) return RU[text];
  const loan = text.match(/^This player is already out on loan/);
  if (loan) return "Игрок уже в аренде и недоступен для этого действия";
  const req = text.match(/^Request failed \((\d+)\)/);
  if (req) return `Запрос не удался (${req[1]})`;
  if (/required$/i.test(text)) return "Не хватает данных запроса";
  return msg;
}
