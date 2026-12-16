"use client";
import StatusScreen, { HomeLink, useStatusCopy } from "@/components/StatusScreen";
import { UI, uiTheme } from "@/constants/uiTokens";
import { useThemeStore } from "@/app/store/themeStore";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const { ru } = useStatusCopy();
  const theme = uiTheme(useThemeStore(s => s.theme));
  return (
    <StatusScreen code="500" title={ru ? "Что-то пошло не так" : "Something went wrong"}
      text={ru ? "Ничего страшного: данные карьеры сохранены. Попробуй ещё раз или вернись на главную." : "No worries: your career data is saved. Try again or go back home."}>
      <button onClick={reset} className={`px-5 py-3 font-black ${UI[theme].ghostOn}`}>{ru ? "Повторить" : "Try again"}</button>
      <HomeLink />
    </StatusScreen>
  );
}
