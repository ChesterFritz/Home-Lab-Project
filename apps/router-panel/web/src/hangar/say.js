// Numbers and times the way the rooms say them. Nothing here ever returns a bare dash.
import { bits, duration } from "../lib/format.js";
export const rate = (bps) => { if (bps == null) return "No data"; const b = bits(bps); return `${b.value} ${b.unit}`; };
export const span = (sec) => (sec == null ? "Unknown" : duration(sec));
export const n0 = (v) => (v == null ? "?" : v >= 100 ? String(Math.round(v)) : v.toFixed(v >= 10 ? 0 : 1));
export const count = (v) => (v ?? 0).toLocaleString("en-US");
export const time = (t, sec) => new Date(t * 1000).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", second: sec ? "2-digit" : undefined });
export const day = (t) => new Date(t * 1000).toLocaleString("en-US", { month: "short", day: "numeric" });
export const stamp = (t) => new Date(t * 1000).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
export const dbm = (v) => `${v < 0 ? "-" : ""}${Math.abs(v)} dBm`;
export const BAND = { "5g": "5 GHz", "2g": "2.4 GHz", lan: "Cable" };
export const HUE = { "5g": "#ffb23e", "2g": "#8fe0c8", lan: "#f6eedd" };
export const STATUS = { risk: { label: "Fix this", c: "#ff6a4a" }, warn: { label: "Check this", c: "#ffb23e" }, info: { label: "Good to know", c: "#b9bfb6" }, ok: { label: "Fine", c: "#7fd6a8" } };
export const WEIGHT = { critical: "Urgent", high: "Important", medium: "Moderate", low: "Minor" };
// The next round number at or above v, for the top of a chart.
export function nice(v, steps = [1, 2, 2.5, 5, 10]) { const e = 10 ** Math.floor(Math.log10(Math.max(v, 1e-9))); for (const m of steps) if (m * e >= v) return m * e; }
export const bars = (rssi) => (rssi == null ? 0 : rssi >= -55 ? 4 : rssi >= -65 ? 3 : rssi >= -72 ? 2 : 1);
