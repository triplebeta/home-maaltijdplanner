import { api } from "./api";

export function pushSupported(): boolean {
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

/** Asks permission and registers this device for push notifications. Returns a Dutch status text. */
export async function enablePush(): Promise<string> {
  if (!pushSupported()) return "Dit apparaat ondersteunt geen meldingen. Zet de app op iPhone eerst op het beginscherm.";
  const { publicKey } = await api.pushPublicKey();
  if (!publicKey) return "Meldingen zijn op de server nog niet ingesteld.";
  if ((await Notification.requestPermission()) !== "granted") return "Meldingen zijn niet toegestaan.";
  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: publicKey,
  });
  await api.subscribeToPush(subscription.toJSON());
  return "Meldingen staan aan op dit apparaat.";
}
