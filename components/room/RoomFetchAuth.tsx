"use client";
// Подключает токен игрока к запросам /api/** (см. lib/roomFetch.ts). Ничего не рисует.
// Подмена ставится при загрузке модуля — раньше любых эффектов страниц.
import { installRoomFetch } from "@/lib/roomFetch";

installRoomFetch();

export default function RoomFetchAuth() { return null; }
