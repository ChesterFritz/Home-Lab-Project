// Which theme this device shows: "anime" (the painted world) or "normal" (plain pages).
// The two never load together, so switching saves the choice and reopens the same page.
const KEY = "router-panel-look";

export function look() {
  try { return localStorage.getItem(KEY) === "normal" ? "normal" : "anime"; } catch { return "anime"; }
}

let going = false;
export function setLook(next) {
  if (going || next === look()) return;
  try { localStorage.setItem(KEY, next); } catch { return; }
  going = true;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return location.reload();
  // Fade to the colour the other theme starts on, so there is no flash in between.
  const veil = document.createElement("div");
  const dark = document.documentElement.dataset.mode === "dark";
  veil.style.cssText = `position:fixed;inset:0;z-index:9999;background:${next === "anime" ? "#05090a" : dark ? "#111a15" : "#f4efe7"}`;
  document.body.append(veil);
  veil.animate({ opacity: [0, 1] }, { duration: 260, easing: "ease-out", fill: "both" });
  setTimeout(() => location.reload(), 270);
}
