import { get } from "./api.js";

// Shared app state, polled while the tab is visible.
export const app = $state({
  overview: null,
  devices: null,
  wifi: null,
  network: null,
  homelab: null,
  apps: null,       // top apps from the ad-blocking DNS
  security: null,   // security checks and the watch log
  blocking: null,   // ad blocking: today's numbers, and is it on or paused
  speed: null,      // speed test history
  neighbours: null, // nearby Wi‑Fi networks heard by the router
  updated: {},     // what -> unix seconds of last good load
  error: "",
  homelabError: "",
  blockingError: "",
  toast: null,
});

let toastTimer;
export function toast(text, kind = "ok") {
  app.toast = { text, kind };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (app.toast = null), kind === "error" ? 7000 : 4500);
}

// These don't come from the router, so their page shows the problem, not the banner on top.
const ownError = { homelab: "homelabError", blocking: "blockingError" };
const paths = { homelab: "/api/homelab/state" };

export async function load(what, fresh = false) {
  try {
    const data = await get(`${paths[what] ?? `/api/${what}`}${fresh && !paths[what] ? "?fresh=1" : ""}`);
    app[what] = data;
    app.updated[what] = Date.now() / 1000;
    if (ownError[what]) app[ownError[what]] = "";
    else app.error = data.router_error || "";
    return data;
  } catch (e) {
    if (e.status === 401) location.reload();
    if (ownError[what]) app[ownError[what]] = e.message;
    else app.error = e.message;
  }
}

// Poll `what` every `ms` while the page is visible. Returns a cleanup function.
export function poll(what, ms, fresh = false) {
  load(what, fresh);
  const t = setInterval(() => !document.hidden && load(what), ms);
  const vis = () => !document.hidden && load(what);
  document.addEventListener("visibilitychange", vis);
  return () => { clearInterval(t); document.removeEventListener("visibilitychange", vis); };
}
