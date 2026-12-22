// Seasonal look. "auto" turns Christmas on by itself from 1 December to 31 December;
// "on" and "off" override it. Snow can be switched off on its own. Remembered per device.
const KEY = "router-panel-season";
const SNOW = "router-panel-snow";

function read(k, d) {
  try { return localStorage.getItem(k) || d; } catch { return d; }
}

export const season = $state({ mode: read(KEY, "auto"), snow: read(SNOW, "on") === "on", now: new Date() });

export const isDecember = (d = new Date()) => d.getMonth() === 11;
export function christmasOn() {
  return season.mode === "on" || (season.mode === "auto" && isDecember(season.now));
}

export function setSeason(mode) {
  season.mode = mode;
  try { mode === "auto" ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, mode); } catch { /* private mode */ }
  applySeason();
}
// The normal theme's festive colours hang off this attribute; the anime one ignores it.
export function applySeason() {
  if (christmasOn()) document.documentElement.dataset.season = "christmas";
  else delete document.documentElement.dataset.season;
}

export function setSnow(on) {
  season.snow = on;
  try { localStorage.setItem(SNOW, on ? "on" : "off"); } catch { /* private mode */ }
}

// Days until 25 December this year (0 on the day, negative after).
export function daysToChristmas(d = season.now) {
  const xmas = new Date(d.getFullYear(), 11, 25);
  const today = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.round((xmas - today) / 86400000);
}

export function greeting(d = season.now) {
  const n = daysToChristmas(d);
  if (d.getMonth() !== 11) return "Happy holidays";
  if (n > 1) return `${n} days until Christmas`;
  if (n === 1) return "Christmas Eve";
  if (n === 0) return "Merry Christmas";
  if (d.getDate() === 31) return "Happy New Year's Eve";
  return "Happy holidays";
}

// Re-check every 10 minutes so an open panel switches on at midnight, 1 December.
setInterval(() => { season.now = new Date(); applySeason(); }, 600000);
