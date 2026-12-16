import type { Metadata, Viewport } from "next";
import "./globals.css";
import StoreHydrator from "@/app/StoreHydrator";
import RoomFetchAuth from "@/components/room/RoomFetchAuth";
import NetworkStatus from "@/components/NetworkStatus";

export const metadata: Metadata = {
  title: "Career Mode",
  description: "Football Manager Career Mode",
  applicationName: "Career Mode",
  icons: { icon: [{ url: "/icons/favicon-classic.svg", type: "image/svg+xml" }, { url: "/icons/favicon-64.png", sizes: "64x64", type: "image/png" }], apple: "/icons/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "Career", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#04060f" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <RoomFetchAuth />
        <StoreHydrator />
        <NetworkStatus />
        {children}
      </body>
    </html>
  );
}
