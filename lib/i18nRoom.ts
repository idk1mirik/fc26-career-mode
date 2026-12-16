// lib/i18nRoom.ts — тексты лобби мультиплеера (en / ru).
import type { Locale } from "./i18n";

export interface RoomCopy {
  title: string; roomCode: string; copy: string; copied: string; shareHint: string;
  nickLabel: string; nickPlaceholder: string; nickRule: string; joinTitle: string; joinBtn: string; joining: string;
  roomInfo: (host: string | null, n: number, max: number) => string;
  players: (n: number, max: number) => string; hostBadge: string; you: string; online: string; offline: string;
  noClub: string; ready: string; notReady: string; kick: string; leave: string; back: string;
  leagueTitle: string; leagueHint: string; leagueNone: string; leagueClubs: (n: number) => string; leagueTooSmall: (n: number) => string; leagueHostOnly: string;
  clubsTitle: string; clubsNeedLeague: string; clubTaken: (nick: string) => string; clubMine: string; clubFree: string;
  imReady: string; cancelReady: string; pickClubFirst: string;
  start: string; starting: string; waitHost: string; startedRedirect: string;
  startBlock: { no_league: string; no_club: string; not_ready: string; too_many: string };
  chat: string; chatPlaceholder: string; send: string; chatEmpty: string;
  loading: string; notFound: string; roomStarted: string; removed: string; retry: string;
  event: {
    join: (n: string) => string; leave: (n: string) => string; kick: (n: string) => string;
    host: (n: string) => string; league: (l: string) => string; start: () => string; round: (n: number) => string;
  };
  random: { btn: string; modeTitle: string; modeHint: string; lateJoin: string };
  summary: { title: string; champion: string; place: (n: number) => string; pts: string; gd: string; managers: string; loading: string };
  invite: { link: string; linkCopied: string; share: string; qr: string; hideQr: string; scan: string; shareText: (code: string) => string };

  picker: {
    leagueEyebrow: string; clubEyebrow: string; settingsEyebrow: string; settingsTitle: string;
    searchLeagues: string; searchClubs: string; change: string; collapse: string; selected: string;
    sortOvr: string; sortBudget: string; sortName: string; freeOnly: string; freeCount: (n: number, total: number) => string;
    noResults: (q: string) => string; releaseHint: string; needPlayers: (n: number) => string;
    randomTitle: string; randomHint: string; rolling: string; noFree: string; rolled: (club: string) => string; randomOn: string;
  };
  alerts: { roundPlayed: (n: number) => string; halftime: string; waiting: string; seasonFinished: string; newPlayer: (nick: string) => string; soundOn: string; soundOff: string };
  lists: {
    mineTitle: string; openTitle: string; noneMine: string; noneOpen: string; open: string; join: string; players: (n: number, max: number) => string;
    hostBy: (n: string) => string; seasonDone: string; moved: string; inGame: string; inLobby: string; loading: string;
    publicTitle: string; publicHint: string; makeHost: string; backToGame: string;
  };
  live: {
    title: string; halftime: string; yourSide: string; tactic: string; subsTitle: string; subsLeft: (n: number) => string; addSub: string; removeSub: string;
    out: string; inn: string; ready: string; notReady: string; waiting: string; readyChip: string; othersPlaying: string; noEvents: string; secret: string;
    settingTitle: string; settingHint: string; off: string; on: string;
  };
  tour: {
    step: (n: number) => string; waiting: (ready: number, total: number) => string; imReady: string; cancel: string;
    playing: string; finished: string; noMatch: string; nextSeason: string; movingOn: string; saveNote: string; force: string; forceHint: string; lobby: string; notReadyHint: string;
  };
  errors: Record<string, string>;
}

const EN: RoomCopy = {
  title: "Multiplayer lobby", roomCode: "Room code", copy: "Copy", copied: "Copied", shareHint: "Send this code to your friends",
  nickLabel: "Your nickname", nickPlaceholder: "2–20 characters", nickRule: "Letters, digits, space, _ . -", joinTitle: "Join the room", joinBtn: "Join", joining: "Joining…",
  roomInfo: (h, n, m) => `${h ? `Host: ${h} · ` : ""}${n}/${m} players`,
  players: (n, m) => `Players ${n}/${m}`, hostBadge: "Host", you: "you", online: "online", offline: "offline",
  noClub: "No club yet", ready: "Ready", notReady: "Not ready", kick: "Remove", leave: "Leave room", back: "Back",
  leagueTitle: "League", leagueHint: "Everyone plays in one league. A league can't have more players than clubs.", leagueNone: "Not chosen", leagueClubs: n => `${n} clubs`, leagueTooSmall: n => `Too small for ${n} players`, leagueHostOnly: "Only the host picks the league",
  clubsTitle: "Pick your club", clubsNeedLeague: "The host must choose a league first", clubTaken: nick => `Taken by ${nick}`, clubMine: "Your club", clubFree: "Free",
  imReady: "I'm ready", cancelReady: "Not ready", pickClubFirst: "Pick a club first",
  start: "Start the season", starting: "Starting…", waitHost: "Waiting for the host to start", startedRedirect: "The season has started. Opening the game…",
  startBlock: { no_league: "Choose a league", no_club: "Everyone must pick a club", not_ready: "Waiting for players to get ready", too_many: "More players than clubs" },
  chat: "Chat", chatPlaceholder: "Write a message…", send: "Send", chatEmpty: "No messages yet",
  loading: "Loading…", notFound: "Room not found. Check the code.", roomStarted: "This room has already started.", removed: "You were removed from the room.", retry: "Try again",
  event: {
    join: n => `${n} joined`, leave: n => `${n} left`, kick: n => `${n} was removed`,
    host: n => `${n} is the host now`, league: l => `League: ${l}`, start: () => "The season has started", round: n => `Round ${n} played`,
  },
  alerts: { roundPlayed: n => `Round ${n} played`, halftime: "Half-time in your match", waiting: "Everyone is waiting for you", seasonFinished: "The season is finished", newPlayer: nick => `${nick} joined the room`, soundOn: "Sound on", soundOff: "Sound off" },
  lists: {
    mineTitle: "Your rooms", openTitle: "Open rooms", noneMine: "You are not in any room yet.", noneOpen: "No open rooms right now.", open: "Continue", join: "Join",
    players: (n, m) => `${n}/${m} players`, hostBy: n => `host ${n}`, seasonDone: "season finished", moved: "moved to a new room", inGame: "in game", inLobby: "in lobby", loading: "Loading…",
    publicTitle: "Open room", publicHint: "Show this room in the list of open rooms so anyone can join, even in the middle of the season.", makeHost: "Make host", backToGame: "Back to the game",
  },
  random: { btn: "🎲 Random club", modeTitle: "Random clubs", modeHint: "Everyone who joins gets a random free club of the chosen league.", lateJoin: "The game is already running. You will get a random free club." },

  summary: { title: "Season results", champion: "Champion", place: n => `${n}${n === 1 ? "st" : n === 2 ? "nd" : n === 3 ? "rd" : "th"} place`, pts: "pts", gd: "GD", managers: "Managers in the room", loading: "Loading the table…" },
  invite: { link: "Copy link", linkCopied: "Link copied", share: "Share", qr: "QR code", hideQr: "Hide QR", scan: "Scan to join", shareText: code => `Join my FC26 career room: ${code}` },
  picker: {
    leagueEyebrow: "Select league", clubEyebrow: "Select club", settingsEyebrow: "Room rules", settingsTitle: "Settings",
    searchLeagues: "Search leagues…", searchClubs: "Search clubs…", change: "Change league", collapse: "Collapse", selected: "Selected",
    sortOvr: "Sort: OVR", sortBudget: "Sort: Budget", sortName: "Sort: Name", freeOnly: "Free only", freeCount: (n, total) => `${n} of ${total} free`,
    noResults: q => `Nothing found for "${q}"`, releaseHint: "Tap to release", needPlayers: n => `Needs ${n}+ clubs`,
    randomTitle: "Random club", randomHint: "Spin the wheel — fate picks a free club for you", rolling: "Rolling…", noFree: "No free clubs left",
    rolled: club => `You got ${club}!`, randomOn: "Random mode is on — everyone gets a random club",
  },
  live: {
    title: "Live match", halftime: "Half-time", yourSide: "Your team", tactic: "Second-half tactic", subsTitle: "Substitutions", subsLeft: n => `${n} left`,
    addSub: "Add substitution", removeSub: "Remove", out: "Off", inn: "On", ready: "Ready for the second half", notReady: "Change orders",
    waiting: "Waiting for the other managers", readyChip: "ready", othersPlaying: "Half-time in other matches", noEvents: "No events in the first half", secret: "Your orders are hidden from your opponent until the second half.",
    settingTitle: "Live matches", settingHint: "Matches of managers are played in two halves with a half-time break for subs and tactics. Off — rounds are played instantly.", off: "Off", on: "On",
  },
  tour: {
    step: n => `Round ${n}`, waiting: (r, t) => `${r}/${t} ready`, imReady: "I'm ready", cancel: "Cancel ready",
    playing: "Playing the round…", finished: "The season is finished.", noMatch: "no match", nextSeason: "Start the next season", movingOn: "Moving to the new season…",
    saveNote: "Your lineup and tactic are saved when you press Ready. The round starts when everyone is ready.", force: "Play without waiting", forceHint: "Host only: play the round even if someone is not ready", lobby: "Lobby & chat", notReadyHint: "Confirm your lineup and tactic first",
  },
  errors: {
    server_not_configured: "The server has no SUPABASE_SERVICE_ROLE_KEY. Add it to .env.local (and to Vercel) and restart.", server_bad_key: "Supabase rejected the server key. Check that SUPABASE_SERVICE_ROLE_KEY is copied fully and belongs to this project.", db_not_ready: "Room tables are missing in Supabase. Run sql/001_multiplayer_rooms.sql and sql/002_room_tour.sql.",
    no_free_club: "There are no free clubs left in this league.", no_halftime: "There is no half-time right now.", not_in_match: "Your club has no live match in this round.", bad_subs: "These substitutions are not allowed.", bad_setting: "Unsupported setting.",
    season_not_finished: "The season is not finished yet.", rollover_failed: "Could not start the next season. Try again.",
    room_not_playing: "The season has not started yet.", season_finished: "The season is finished.", tick_running: "The round is being played.",
    not_expired: "Time is not up yet.", tick_failed: "The round could not be played. Try again.", room_season: "In a room only the room moves time.",
    unauthorized: "Session problem. Reload the page.", anon_auth_failed: "Could not sign in. Check the Supabase URL and anon key in the environment variables.",
    signup_disabled: "Supabase has new-user sign-ups turned off, which also blocks anonymous sign-ins. Turn on \"Allow new users to sign up\" in the project Auth settings.", anon_bad_key: "Supabase rejected the public key. Check NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY (same project, copied fully) and restart the dev server.",
    anon_disabled: "Anonymous sign-ins are turned off in Supabase. Enable \"Allow anonymous sign-ins\" in the project Auth settings.", anon_captcha: "Supabase requires a captcha for sign-ins. Turn captcha protection off for anonymous sign-ins.",
    nick_length: "Nickname must be 2–20 characters.", nick_chars: "Nickname has unsupported characters.", nick_reserved: "This nickname is reserved.", nick_taken: "This nickname is already used in the room.",
    room_not_found: "Room not found.", room_full: "The room is full.", room_started: "The room has already started.", not_member: "You are not in this room.", not_host: "Only the host can do this.",
    league_unknown: "Unknown league.", league_too_small: "This league has fewer clubs than players in the room.", no_league: "Choose a league first.", club_unknown: "This club is not in the league.", club_taken: "This club was just taken.",
    pick_club: "Pick a club first.", start_no_league: "Choose a league.", start_no_club: "Everyone must pick a club.", start_not_ready: "Not everyone is ready.", start_too_many: "More players than clubs.",
    too_fast: "Slow down a little.", bad_message: "Message is empty.", cant_kick_self: "You can't remove yourself.", member_not_found: "Player not found.", rate_limited: "Too many requests. Try later.",
    already_member: "You are already in this room.", network: "No connection. Try again.", server_error: "Server error. Try again.",
  },
};

const RU: RoomCopy = {
  title: "Лобби мультиплеера", roomCode: "Код комнаты", copy: "Копировать", copied: "Скопировано", shareHint: "Отправь этот код друзьям",
  nickLabel: "Твой ник", nickPlaceholder: "2–20 символов", nickRule: "Буквы, цифры, пробел, _ . -", joinTitle: "Войти в комнату", joinBtn: "Войти", joining: "Входим…",
  roomInfo: (h, n, m) => `${h ? `Хост: ${h} · ` : ""}игроков ${n}/${m}`,
  players: (n, m) => `Игроки ${n}/${m}`, hostBadge: "Хост", you: "ты", online: "в сети", offline: "не в сети",
  noClub: "Клуб не выбран", ready: "Готов", notReady: "Не готов", kick: "Исключить", leave: "Выйти из комнаты", back: "Назад",
  leagueTitle: "Лига", leagueHint: "Все играют в одной лиге. Игроков не может быть больше, чем клубов в лиге.", leagueNone: "Не выбрана", leagueClubs: n => `клубов: ${n}`, leagueTooSmall: n => `Мало клубов для ${n} игроков`, leagueHostOnly: "Лигу выбирает только хост",
  clubsTitle: "Выбери клуб", clubsNeedLeague: "Сначала хост должен выбрать лигу", clubTaken: nick => `Занят: ${nick}`, clubMine: "Твой клуб", clubFree: "Свободен",
  imReady: "Я готов", cancelReady: "Не готов", pickClubFirst: "Сначала выбери клуб",
  start: "Начать сезон", starting: "Запускаем…", waitHost: "Ждём, пока хост начнёт сезон", startedRedirect: "Сезон начался. Открываем игру…",
  startBlock: { no_league: "Выбери лигу", no_club: "Все должны выбрать клуб", not_ready: "Ждём, пока игроки будут готовы", too_many: "Игроков больше, чем клубов" },
  chat: "Чат", chatPlaceholder: "Напиши сообщение…", send: "Отправить", chatEmpty: "Сообщений пока нет",
  loading: "Загрузка…", notFound: "Комната не найдена. Проверь код.", roomStarted: "Эта комната уже началась.", removed: "Тебя исключили из комнаты.", retry: "Повторить",
  event: {
    join: n => `${n} зашёл в комнату`, leave: n => `${n} вышел`, kick: n => `${n} исключён`,
    host: n => `${n} теперь хост`, league: l => `Лига: ${l}`, start: () => "Сезон начался", round: n => `Ход ${n} сыгран`,
  },
  alerts: { roundPlayed: n => `Ход ${n} сыгран`, halftime: "Перерыв в твоём матче", waiting: "Все ждут тебя", seasonFinished: "Сезон завершён", newPlayer: nick => `${nick} вошёл в комнату`, soundOn: "Звук включён", soundOff: "Звук выключен" },
  lists: {
    mineTitle: "Твои комнаты", openTitle: "Открытые комнаты", noneMine: "Ты пока не состоишь ни в одной комнате.", noneOpen: "Открытых комнат сейчас нет.", open: "Продолжить", join: "Войти",
    players: (n, m) => `игроков ${n}/${m}`, hostBy: n => `хост ${n}`, seasonDone: "сезон завершён", moved: "перешла в новую комнату", inGame: "идёт игра", inLobby: "лобби", loading: "Загрузка…",
    publicTitle: "Открытая комната", publicHint: "Показывать комнату в списке открытых, чтобы любой мог войти, даже в середине сезона.", makeHost: "Сделать хостом", backToGame: "Вернуться в игру",
  },
  random: { btn: "🎲 Случайный клуб", modeTitle: "Случайные клубы", modeHint: "Каждому вошедшему достаётся случайный свободный клуб выбранной лиги.", lateJoin: "Игра уже идёт. Тебе достанется случайный свободный клуб." },
  summary: { title: "Итоги сезона", champion: "Чемпион", place: n => `${n}-е место`, pts: "оч.", gd: "РМ", managers: "Менеджеры комнаты", loading: "Загружаем таблицу…" },
  invite: { link: "Скопировать ссылку", linkCopied: "Ссылка скопирована", share: "Поделиться", qr: "QR-код", hideQr: "Скрыть QR", scan: "Сканируй и заходи", shareText: code => `Заходи в мою комнату FC26: ${code}` },
  picker: {
    leagueEyebrow: "Выбор лиги", clubEyebrow: "Выбор клуба", settingsEyebrow: "Правила комнаты", settingsTitle: "Настройки",
    searchLeagues: "Поиск лиг…", searchClubs: "Поиск клубов…", change: "Сменить лигу", collapse: "Свернуть", selected: "Выбрана",
    sortOvr: "Сортировка: OVR", sortBudget: "Сортировка: Бюджет", sortName: "Сортировка: Имя", freeOnly: "Только свободные", freeCount: (n, total) => `Свободно ${n} из ${total}`,
    noResults: q => `По запросу "${q}" ничего нет`, releaseHint: "Нажми, чтобы освободить", needPlayers: n => `Нужно ${n}+ клубов`,
    randomTitle: "Случайный клуб", randomHint: "Крутани барабан — судьба выберет свободный клуб", rolling: "Крутим…", noFree: "Свободных клубов не осталось",
    rolled: club => `Тебе выпал ${club}!`, randomOn: "Включён режим случайных клубов — каждому достаётся случайный",
  },
  live: {
    title: "Живой матч", halftime: "Перерыв", yourSide: "Твоя команда", tactic: "Тактика на второй тайм", subsTitle: "Замены", subsLeft: n => `осталось ${n}`,
    addSub: "Добавить замену", removeSub: "Убрать", out: "Уходит", inn: "Выходит", ready: "Готов ко второму тайму", notReady: "Изменить приказы",
    waiting: "Ждём остальных менеджеров", readyChip: "готов", othersPlaying: "Перерыв в других матчах", noEvents: "В первом тайме событий не было", secret: "Твои приказы скрыты от соперника до начала второго тайма.",
    settingTitle: "Живые матчи", settingHint: "Матчи менеджеров играются в два тайма с перерывом на замены и тактику. «Выкл» — ходы играются мгновенно.", off: "Выкл", on: "Вкл",
  },
  tour: {
    step: n => `Ход ${n}`, waiting: (r, t) => `готовы ${r}/${t}`, imReady: "Я готов", cancel: "Отменить готовность",
    playing: "Играем ход…", finished: "Сезон завершён.", noMatch: "без матча", nextSeason: "Начать новый сезон", movingOn: "Переходим в новый сезон…",
    saveNote: "Состав и тактика сохраняются, когда ты нажимаешь «Готов». Ход начинается, когда готовы все.", force: "Играть без ожидания", forceHint: "Только хост: сыграть ход, даже если кто-то не готов", lobby: "Лобби и чат", notReadyHint: "Сначала подтверди состав и тактику",
  },
  errors: {
    server_not_configured: "На сервере не задан SUPABASE_SERVICE_ROLE_KEY. Добавь его в .env.local (и в Vercel) и перезапусти.", server_bad_key: "Supabase не принял серверный ключ. Проверь, что SUPABASE_SERVICE_ROLE_KEY скопирован целиком и от этого проекта.", db_not_ready: "В Supabase нет таблиц комнат. Выполни sql/001_multiplayer_rooms.sql и sql/002_room_tour.sql.",
    no_free_club: "В этой лиге не осталось свободных клубов.", no_halftime: "Сейчас нет перерыва.", not_in_match: "У твоего клуба нет живого матча в этом ходе.", bad_subs: "Такие замены недопустимы.", bad_setting: "Такая настройка недоступна.",
    season_not_finished: "Сезон ещё не закончен.", rollover_failed: "Не удалось начать новый сезон. Попробуй ещё раз.",
    room_not_playing: "Сезон ещё не начался.", season_finished: "Сезон завершён.", tick_running: "Ход уже играется.",
    not_expired: "Время ещё не вышло.", tick_failed: "Не удалось сыграть ход. Попробуй ещё раз.", room_season: "В комнате время двигает только сама комната.",
    unauthorized: "Проблема с сессией. Перезагрузи страницу.", anon_auth_failed: "Не удалось войти. Проверь NEXT_PUBLIC_SUPABASE_URL и ключ anon в переменных окружения.",
    signup_disabled: "В Supabase выключена регистрация новых пользователей, из-за этого не работает и анонимный вход. Включи «Allow new users to sign up» в настройках Auth проекта.", anon_bad_key: "Supabase не принял публичный ключ. Проверь NEXT_PUBLIC_SUPABASE_URL и NEXT_PUBLIC_SUPABASE_ANON_KEY (один проект, скопированы целиком) и перезапусти dev-сервер.",
    anon_disabled: "В Supabase выключен анонимный вход. Включи «Allow anonymous sign-ins» в настройках Auth проекта.", anon_captcha: "Supabase требует капчу при входе. Отключи капчу для анонимных входов.",
    nick_length: "Ник должен быть от 2 до 20 символов.", nick_chars: "В нике есть недопустимые символы.", nick_reserved: "Этот ник зарезервирован.", nick_taken: "Такой ник уже есть в комнате.",
    room_not_found: "Комната не найдена.", room_full: "Комната заполнена.", room_started: "Комната уже началась.", not_member: "Тебя нет в этой комнате.", not_host: "Это может только хост.",
    league_unknown: "Неизвестная лига.", league_too_small: "В этой лиге клубов меньше, чем игроков в комнате.", no_league: "Сначала выбери лигу.", club_unknown: "Этого клуба нет в лиге.", club_taken: "Этот клуб только что заняли.",
    pick_club: "Сначала выбери клуб.", start_no_league: "Выбери лигу.", start_no_club: "Все должны выбрать клуб.", start_not_ready: "Не все готовы.", start_too_many: "Игроков больше, чем клубов.",
    too_fast: "Не так быстро.", bad_message: "Сообщение пустое.", cant_kick_self: "Себя исключить нельзя.", member_not_found: "Игрок не найден.", rate_limited: "Слишком много запросов. Попробуй позже.",
    already_member: "Ты уже в этой комнате.", network: "Нет соединения. Попробуй ещё раз.", server_error: "Ошибка сервера. Попробуй ещё раз.",
  },
};

export function getRoom(locale: Locale): RoomCopy { return locale === "ru" ? RU : EN; }
/** Текст ошибки API по коду; неизвестный код → общая ошибка сервера. detail — технические подробности в скобках. */
export function roomError(locale: Locale, code: string, detail?: string): string {
  const e = getRoom(locale).errors;
  const text = e[code] ?? e.server_error;
  return detail ? `${text} (${detail})` : text;
}
