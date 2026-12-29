"use client";
import { useEffect, useSyncExternalStore } from "react";
import { useUi } from "../ui";

interface InstallEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
let event: InstallEvent | null = null;
const subs = new Set<() => void>();
const tell = () => subs.forEach((f) => f());

export function Installer() {
  const { toast } = useUi();
  useEffect(() => {
    const offer = (e: Event) => { e.preventDefault(); event = e as InstallEvent; tell(); };
    const done = () => { event = null; tell(); };
    window.addEventListener("beforeinstallprompt", offer);
    window.addEventListener("appinstalled", done);
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).then((reg) => {
        reg.addEventListener("updatefound", () => {
          const w = reg.installing;
          w?.addEventListener("statechange", () => {
            if (w.state === "installed" && navigator.serviceWorker.controller) toast("A new version is ready. It opens the next time you start the app.");
          });
        });
      }).catch((e) => console.error("Offline support could not start", e));
    }
    return () => { window.removeEventListener("beforeinstallprompt", offer); window.removeEventListener("appinstalled", done); };
  }, [toast]);
  return null;
}
/** The browser's install prompt, when it offers one. */
export function useInstall() {
  const e = useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => event, () => null);
  return e ? async () => { await e.prompt(); event = null; tell(); } : null;
}
export const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
export const isInstalled = () => matchMedia("(display-mode: standalone)").matches;
