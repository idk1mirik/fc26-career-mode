import type { MetadataRoute } from "next";

// Манифест приложения: игру можно установить на домашний экран телефона и открывать без адресной строки.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "FC26 Career Mode",
    short_name: "FC26",
    description: "Career mode with friends — squads, transfers, live matches and multiplayer rooms.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#04060f",
    theme_color: "#04060f",
    categories: ["games", "sports"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
