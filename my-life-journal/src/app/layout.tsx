import "@fontsource-variable/figtree";
import "@fontsource-variable/literata";
import "@fontsource-variable/literata/wght-italic.css";
import "./globals.css";
import type { Metadata, Viewport } from "next";
import { AppProvider } from "@/components/app";
import { Installer } from "@/components/shell/pwa";
import { UiProvider } from "@/components/ui";

export const metadata: Metadata = {
  title: { default: "MY LIFE JOURNAL", template: "%s | MY LIFE JOURNAL" },
  description: "A Guided Journey to Growing Deeper in Your Christian Faith. Bible reading, devotional journaling, prayer, and Scripture memory in one quiet place.",
  applicationName: "MY LIFE JOURNAL",
  manifest: "/manifest.webmanifest",
  icons: { icon: [{ url: "/icons/icon.svg", type: "image/svg+xml" }, { url: "/icons/icon-192.png", sizes: "192x192" }], apple: "/icons/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "Life Journal", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};
export const viewport: Viewport = { themeColor: "#f4fafe", viewportFit: "cover", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body><UiProvider><Installer /><AppProvider>{children}</AppProvider></UiProvider></body>
    </html>
  );
}
