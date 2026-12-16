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

    // Браузер предлагает установку один раз — запоминаем, чтобы показать кнопку «Установить» рядом с темами
    const onPrompt = (e: Event) => { e.preventDefault(); (window as unknown as { __installPrompt?: Event }).__installPrompt = e; window.dispatchEvent(new Event("pwa-installable")); };
    const onInstalled = () => { (window as unknown as { __installPrompt?: Event }).__installPrompt = undefined; window.dispatchEvent(new Event("pwa-installable")); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);

    // Значок вкладки и цвет адресной строки меняются вместе с темой
    const FAVICON: Record<string, string> = { classic: "/icons/favicon-classic.svg", aurora: "/icons/favicon-aurora.svg", maleficent: "/icons/favicon-maleficent.svg" };
    const BAR: Record<string, string> = { classic: "#04060f", aurora: "#fef6ff", maleficent: "#04000a" };
    const apply = (t: string) => {
      const key = FAVICON[t] ? t : "classic";
      document.documentElement.dataset.theme = key;
      document.querySelectorAll('link[rel~="icon"]').forEach(n => n.remove());
      const link = document.createElement("link");
      link.rel = "icon"; link.type = "image/svg+xml"; link.href = FAVICON[key];
      document.head.appendChild(link);
      let meta = document.querySelector('meta[name="theme-color"]') as HTMLMetaElement | null;
      if (!meta) { meta = document.createElement("meta"); meta.name = "theme-color"; document.head.appendChild(meta); }
      meta.content = BAR[key];
    };
    apply(useThemeStore.getState().theme);
    const unsub = useThemeStore.subscribe(s => apply(s.theme));
    return () => { unsub(); window.removeEventListener("beforeinstallprompt", onPrompt); window.removeEventListener("appinstalled", onInstalled); };
  }, []);

  return null;
}
