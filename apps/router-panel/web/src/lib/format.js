export function bits(bps) {
  if (bps == null) return { value: "–", unit: "" };
  if (bps >= 1e9) return { value: (bps / 1e9).toFixed(2), unit: "Gbps" };
  if (bps >= 1e6) return { value: (bps / 1e6).toFixed(bps >= 1e8 ? 0 : 1), unit: "Mbps" };
  if (bps >= 1e3) return { value: (bps / 1e3).toFixed(0), unit: "kbps" };
  return { value: Math.round(bps).toString(), unit: "bps" };
}

export function bytes(n) {
  if (n == null) return "–";
  const u = ["B", "KB", "MB", "GB", "TB"];
  let i = 0;
  while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
  return `${n.toFixed(n >= 10 || i === 0 ? 0 : 1)} ${u[i]}`;
}

export function duration(sec) {
  if (sec == null) return "–";
  const d = Math.floor(sec / 86400), h = Math.floor((sec % 86400) / 3600), m = Math.floor((sec % 3600) / 60);
  if (d) return `${d}d ${h}h`;
  if (h) return `${h}h ${m}m`;
  return `${m}m`;
}

// 3,060,000 s -> "35 days 10 hours"
export function longDuration(sec) {
  if (sec == null) return "";
  const d = Math.floor(sec / 86400), h = Math.floor((sec % 86400) / 3600), m = Math.floor((sec % 3600) / 60);
  const u = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
  return d ? `${u(d, "day")} ${u(h, "hour")}` : h ? `${u(h, "hour")} ${u(m, "minute")}` : u(m, "minute");
}

export function ago(ts) {
  if (!ts) return "";
  const s = Math.max(0, Date.now() / 1000 - ts);
  if (s < 10) return "just now";
  if (s < 60) return `${Math.round(s)}s ago`;
  return `${duration(s)} ago`;
}

// "0Days,03:50:44" -> "3h 50m"
export function routerDuration(s) {
  const m = /(\d+)Days,(\d+):(\d+):(\d+)/.exec(s || "");
  if (!m) return s || "";
  return duration(+m[1] * 86400 + +m[2] * 3600 + +m[3] * 60 + +m[4]);
}

// Wi-Fi signal: dBm -> 0..4 bars and a word
export function signal(rssi) {
  if (rssi == null) return { bars: 0, word: "" };
  if (rssi >= -55) return { bars: 4, word: "Excellent" };
  if (rssi >= -65) return { bars: 3, word: "Good" };
  if (rssi >= -72) return { bars: 2, word: "Fair" };
  return { bars: 1, word: "Weak" };
}

export const bandName = { "5g": "5 GHz", "2g": "2.4 GHz", lan: "Cable" };
// Tailwind class sets per connection type: each band is a "line" with its own colour,
// shown as a small square beside its name (kept as full strings so Tailwind sees them).
export const band = {
  "5g": { bg: "bg-line-5g", stroke: "stroke-line-5g", fill: "fill-line-5g" },
  "2g": { bg: "bg-line-2g", stroke: "stroke-line-2g", fill: "fill-line-2g" },
  lan: { bg: "bg-line-lan", stroke: "stroke-line-lan", fill: "fill-line-lan" },
};

export function deviceName(d) {
  if (d.name) return d.name.replace(/-/g, " ");
  if (d.hint && !/^(android-dhcp|MSFT|udhcp)/.test(d.hint)) return d.hint;
  if (d.vendor) return `${d.vendor} device`;
  if (/^android-dhcp/.test(d.hint)) return "Android device";
  if (/^MSFT/.test(d.hint)) return "Windows PC";
  if (/^udhcp/.test(d.hint)) return "Smart device";
  return d.random_mac ? "Private device" : "Unknown device";
}

// "Made by Apple", or why there's no maker. Empty when the name already says it.
export function maker(d) {
  if (d.vendor) return deviceName(d).startsWith(d.vendor) ? "" : `Made by ${d.vendor}`;
  return d.random_mac ? "Private address, maker hidden" : "";
}
