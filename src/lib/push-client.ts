// Browser push for followed MPs. Off by default; when the reader turns it on, the push subscription and the list of
// followed MP ids are stored by the Worker (KV), nothing else. Turning it off deletes the record.
const FOLLOW = "fp-follow", FLAG = "fp-push";
const read = (): string[] => { try { return JSON.parse(localStorage.getItem(FOLLOW) || "[]"); } catch { return []; } };
export const pushSupported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
export const pushOn = () => { try { return localStorage.getItem(FLAG) === "1"; } catch { return false; } };
const b64 = (s: string) => { const p = "=".repeat((4 - (s.length % 4)) % 4); const r = atob((s + p).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from(r, (c) => c.charCodeAt(0)); };

async function post(sub: PushSubscription) {
  const r = await fetch("/api/push", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sub: sub.toJSON(), follows: read() }) });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "Uloženie sa nepodarilo.");
}

export async function enablePush() {
  if (!pushSupported()) throw new Error("Tento prehliadač upozornenia nepodporuje. Na iPhone pridajte stránku na plochu (Zdieľať → Pridať na plochu) a otvorte ju odtiaľ.");
  if ((await Notification.requestPermission()) !== "granted") throw new Error("Upozornenia sú v prehliadači zablokované. Povoľte ich v nastaveniach stránky.");
  const k = await fetch("/api/push/key").then((r) => r.json()).catch(() => ({}));
  if (!k.key) throw new Error(k.error || "Upozornenia sú dočasne nedostupné.");
  const reg = await navigator.serviceWorker.register("/sw.js").then(() => navigator.serviceWorker.ready);
  let sub: PushSubscription;
  try { sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(k.key) })); }
  catch { throw new Error("Prehliadač odmietol prihlásenie na upozornenia. Skontrolujte povolenia stránky, prípadne skúste iný prehliadač."); }
  await post(sub);
  localStorage.setItem(FLAG, "1");
}

export async function disablePush() {
  localStorage.removeItem(FLAG);
  const reg = await navigator.serviceWorker?.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) { await fetch("/api/push", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => {}); await sub.unsubscribe().catch(() => {}); }
}

/** Re-send the followed list after it changed (no-op when push is off). */
export async function syncPush() {
  if (!pushOn() || !pushSupported()) return;
  const reg = await navigator.serviceWorker.getRegistration(); const sub = await reg?.pushManager.getSubscription();
  if (sub) await post(sub).catch(() => {}); else localStorage.removeItem(FLAG);
}
