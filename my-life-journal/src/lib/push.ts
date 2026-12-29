"use client";
import { cloudEnabled, supabase } from "./supabase";

const KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
export const pushSupported = () => cloudEnabled && Boolean(KEY) && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
export const pushConfigured = cloudEnabled && Boolean(KEY);

const registration = () => navigator.serviceWorker.getRegistration();
export async function pushOnHere() { return Boolean(await (await registration())?.pushManager.getSubscription()); }
const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "=")), (c) => c.charCodeAt(0));

/** Turns reminders on for this device. Throws a message that can be shown. */
export async function subscribePush() {
  if ((await Notification.requestPermission()) !== "granted") throw new Error("Notifications are blocked for this app. You can allow them in your browser or phone settings.");
  const reg = await registration();
  if (!reg) throw new Error("The app is still getting ready. Please reload and try again.");
  await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(KEY!) }));
  const j = sub.toJSON();
  const { error } = await supabase().from("push_subscriptions").insert({ endpoint: sub.endpoint, p256dh: j.keys!.p256dh, auth: j.keys!.auth });
  if (error && error.code !== "23505") { await sub.unsubscribe(); throw new Error("Reminders could not be turned on. Please check your connection and try again."); }
}
export async function unsubscribePush() {
  const sub = await (await registration())?.pushManager.getSubscription();
  if (!sub) return;
  await supabase().from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
  await sub.unsubscribe();
}
