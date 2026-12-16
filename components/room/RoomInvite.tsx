"use client";
// components/room/RoomInvite.tsx — приглашение в комнату: ссылка, «Поделиться» (на телефоне) и QR-код в стиле темы.
import { useState } from "react";
import { UI, uiTheme } from "@/constants/uiTokens";
import ThemedQr from "@/components/room/ThemedQr";
import { feedback } from "@/lib/feedback";
import type { RoomCopy } from "@/lib/i18nRoom";

export default function RoomInvite({ theme, t, code }: { theme: string; t: RoomCopy; code: string }) {
  const ui = UI[uiTheme(theme)];
  const [showQr, setShowQr] = useState(false);
  const [copied, setCopied] = useState(false);
  const link = typeof window === "undefined" ? "" : `${window.location.origin}/multiplayer/${code}`;
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  const copyLink = async () => {
    try { await navigator.clipboard.writeText(link); setCopied(true); feedback.ok(); setTimeout(() => setCopied(false), 1800); } catch { /* буфер недоступен */ }
  };
  const share = async () => {
    try { await navigator.share({ title: "Career Mode", text: t.invite.shareText(code), url: link }); } catch { /* пользователь отменил */ }
  };

  return (
    <div className="mt-1">
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={copyLink} className={`px-4 py-2.5 font-black ${copied ? ui.ghostOn : ui.ghost}`}>🔗 {copied ? t.invite.linkCopied : t.invite.link}</button>
        {canShare && <button type="button" onClick={share} className={`px-4 py-2.5 font-black ${ui.ghost}`}>📤 {t.invite.share}</button>}
        <button type="button" onClick={() => setShowQr(v => !v)} aria-expanded={showQr} className={`px-4 py-2.5 font-black ${showQr ? ui.ghostOn : ui.ghost}`}>▦ {showQr ? t.invite.hideQr : t.invite.qr}</button>
      </div>
      {showQr && link && (
        <div className="mt-4 flex justify-center pk-in">
          <ThemedQr value={link} theme={theme} caption={t.invite.scan} size={208} />
        </div>
      )}
    </div>
  );
}
