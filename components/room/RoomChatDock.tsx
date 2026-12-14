"use client";
// components/room/RoomChatDock.tsx — чат комнаты прямо на игровом экране: кнопка в углу, непрочитанные сообщения, панель чата.
import { useEffect, useRef, useState } from "react";
import RoomChat, { type ChatMsg } from "./RoomChat";
import { getRoom } from "@/lib/i18nRoom";
import { getRoomTheme } from "./roomTheme";
import type { Locale } from "@/lib/i18n";

export default function RoomChatDock({ messages, myNick, locale, theme, onSend }: {
  messages: ChatMsg[]; myNick: string; locale: Locale; theme: string; onSend: (text: string) => Promise<void>;
}) {
  const t = getRoom(locale);
  const th = getRoomTheme(theme);
  const [open, setOpen] = useState(false);
  const seen = useRef<number | null>(null);          // id последнего прочитанного сообщения
  const lastId = messages.length ? messages[messages.length - 1].id : 0;

  // Первая загрузка — всё считается прочитанным; дальше «прочитано» двигается, пока панель открыта
  useEffect(() => { if (seen.current === null && messages.length) seen.current = lastId; }, [messages.length, lastId]);
  useEffect(() => { if (open) seen.current = lastId; }, [open, lastId]);

  const unread = seen.current === null ? 0 : messages.filter(m => m.kind === "user" && m.id > (seen.current ?? 0) && m.nick !== myNick).length;

  return (
    <div className="fixed bottom-4 right-4 z-40 flex flex-col items-end gap-2">
      {open && (
        <div className="w-[min(92vw,22rem)] h-[26rem] shadow-2xl">
          <RoomChat messages={messages} myNick={myNick} locale={locale} theme={theme} onSend={onSend} />
        </div>
      )}
      <button onClick={() => setOpen(o => !o)} className={`${th.btn} !rounded-full !px-5 !py-3 shadow-xl relative`}>
        {open ? "×" : `💬 ${t.chat}`}
        {!open && unread > 0 && (
          <span className="absolute -top-2 -right-2 animate-bounce bg-red-500 text-white text-[11px] font-black rounded-full min-w-[1.4rem] h-[1.4rem] flex items-center justify-center px-1">{unread > 9 ? "9+" : unread}</span>
        )}
      </button>
    </div>
  );
}
