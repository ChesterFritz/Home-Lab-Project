// Theme: dark by default (the console look); "light" or "system" (follow the device) on request.
// Remembered per device.
const KEY = "router-panel-theme";
const media = matchMedia("(prefers-color-scheme: dark)");

function read() {
  try { return localStorage.getItem(KEY) || "dark"; } catch { return "dark"; }
}

export const theme = $state({ mode: read() });

export function setTheme(mode) {
  theme.mode = mode;
  try { mode === "dark" ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, mode); } catch { /* private mode */ }
  apply();
}

export function apply() {
  const dark = theme.mode === "dark" || (theme.mode === "system" && media.matches);
  document.documentElement.dataset.mode = dark ? "dark" : "light";
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", dark ? "#0f0f0e" : "#f1eee6"));
}

media.addEventListener("change", apply);
