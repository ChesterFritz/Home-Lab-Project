// Theme: follows the device by default; "light" or "dark" on request.
// Remembered per device.
const KEY = "router-panel-theme";
const media = matchMedia("(prefers-color-scheme: dark)");

function read() {
  try { return localStorage.getItem(KEY) || "system"; } catch { return "system"; }
}

export const theme = $state({ mode: read() });

export function setTheme(mode) {
  theme.mode = mode;
  try { mode === "system" ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, mode); } catch { /* private mode */ }
  apply();
}

export function apply() {
  const dark = theme.mode === "dark" || (theme.mode === "system" && media.matches);
  document.documentElement.dataset.mode = dark ? "dark" : "light";
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", dark ? "#0e1a14" : "#f4efe7"));
}

media.addEventListener("change", apply);
