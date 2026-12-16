"use client";
import StatusScreen, { HomeLink, useStatusCopy } from "@/components/StatusScreen";

export default function NotFound() {
  const { ru } = useStatusCopy();
  return (
    <StatusScreen code="404" title={ru ? "Такой страницы нет" : "Page not found"}
      text={ru ? "Ссылка устарела или в адресе ошибка. Вернись на главную и попробуй ещё раз." : "The link is outdated or the address has a typo. Go back home and try again."}>
      <HomeLink />
    </StatusScreen>
  );
}
