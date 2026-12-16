// app/StoreHydrator.tsx
"use client";

import { useEffect } from "react";
import { useCareerStore } from "@/app/store/careerStore";
import { useThemeStore } from "@/app/store/themeStore";

export default function StoreHydrator() {
  useEffect(() => {
    useCareerStore.persist.rehydrate();
    useThemeStore.persist.rehydrate();

    // Тема на <html data-theme="…">: глобальный CSS (скроллбары, выделение, фокус, цвет фона под «резиновой»
    // прокруткой на телефоне) подстраивается под выбранную тему на любой странице.
    // Сервис-воркер нужен только для установки на домашний экран; в разработке не регистрируем, чтобы не мешал
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => { /* не критично */ });
    }

    const apply = (t: string) => { document.documentElement.dataset.theme = t || "classic"; };
    apply(useThemeStore.getState().theme);
    return useThemeStore.subscribe(s => apply(s.theme));
  }, []);

  return null;
}
