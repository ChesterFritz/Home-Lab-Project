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
  speed: null,      // speed test history
  neighbours: null, // nearby Wi‑Fi networks heard by the router
  updated: {},     // what -> unix seconds of last good load
  error: "",
  homelabError: "",
  toast: null,
});

let toastTimer;
export function toast(text, kind = "ok") {
  app.toast = { text, kind };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (app.toast = null), kind === "error" ? 7000 : 4500);
}

const paths = { homelab: "/api/homelab/state" };

export async function load(what, fresh = false) {
  try {
    const data = await get(`${paths[what] ?? `/api/${what}`}${fresh && !paths[what] ? "?fresh=1" : ""}`);
    app[what] = data;
    app.updated[what] = Date.now() / 1000;
    if (what === "homelab") app.homelabError = "";
    else app.error = data.router_error || "";
    return data;
  } catch (e) {
    if (e.status === 401) location.reload();
    if (what === "homelab") app.homelabError = e.message;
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
