// Motion for the whole panel, kept in one place so the components stay plain.
//  - reveal: cards and table rows rise in, staggered, as they scroll into view
//  - numbers: every big figure (.fig) counts to its new value instead of jumping
//  - spotlight: a soft light follows the pointer across cards and tiles
//  - ripple: buttons and chips answer a press with a ripple
//  - pageTransition: tab changes slide through the View Transitions API
// Everything is skipped when the viewer asks for reduced motion.
import { flushSync } from "svelte";

export const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

const TARGETS = ".tile, .card, .panel, main > div > section, [data-reveal-item]";
const ROWS = "tbody tr, ol > li, ul.reveal-list > li";

/* ── reveal ─────────────────────────────────────────────── */
export function reveal(node) {
  if (reduced()) return {};
  const born = performance.now();
  const seen = new WeakSet();
  let raf = 0;

  const io = new IntersectionObserver((entries) => {
    const show = entries.filter((e) => e.isIntersecting).map((e) => e.target);
    show.sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    show.forEach((el, i) => {
      io.unobserve(el);
      const step = el.matches(ROWS) ? 28 : 70;
      el.style.setProperty("--d", `${Math.min(i, 14) * step}ms`);
      el.classList.add("in");
      countIn(el);
      el.addEventListener("animationend", () => { el.classList.remove("in"); el.removeAttribute("data-reveal"); el.style.removeProperty("--d"); }, { once: true });
    });
  }, { rootMargin: "0px 0px -6% 0px", threshold: 0.04 });

  function scan() {
    raf = 0;
    // Only things that appear while the page is settling animate; later poll updates don't.
    if (performance.now() - born > 2600) return;
    for (const el of node.querySelectorAll(`${TARGETS}, ${ROWS}`)) {
      if (seen.has(el)) continue;
      seen.add(el);
      const outer = el.parentElement?.closest(TARGETS);
      if (outer && node.contains(outer) && !el.matches(ROWS)) continue; // nested card: its parent moves it
      el.setAttribute("data-reveal", "");
      io.observe(el);
    }
  }
  const mo = new MutationObserver(() => { if (!raf) raf = requestAnimationFrame(scan); });
  mo.observe(node, { childList: true, subtree: true });
  scan();
  const stop = setTimeout(() => mo.disconnect(), 2800);
  return { destroy() { io.disconnect(); mo.disconnect(); clearTimeout(stop); cancelAnimationFrame(raf); } };
}

/* ── numbers ────────────────────────────────────────────── */
const NUM = /-?\d+(?:[.,]\d+)?/;
const written = new WeakMap(); // text node -> the string we last wrote, so our own writes are ignored
const running = new WeakMap();
const goal = new WeakMap(); // text node -> where its count is heading, while it is still counting
const ease = (t) => 1 - Math.pow(1 - t, 4);

function tweenText(textNode, from, toStr, ms = 900) {
  const m = toStr.match(NUM);
  if (!m) return;
  const to = parseFloat(m[0].replace(",", "."));
  if (!Number.isFinite(from) || from === to) return;
  const decimals = (m[0].split(/[.,]/)[1] || "").length;
  const pre = toStr.slice(0, m.index), post = toStr.slice(m.index + m[0].length);
  const t0 = performance.now();
  cancelAnimationFrame(running.get(textNode));
  written.delete(textNode);
  goal.set(textNode, toStr);
  const frame = (now) => {
    // Svelte wrote something newer: stop and let it win.
    if (written.has(textNode) && textNode.nodeValue !== written.get(textNode)) { goal.delete(textNode); return; }
    const k = Math.max(0, Math.min(1, (now - t0) / ms)); // the first frame can carry a time before t0
    const v = from + (to - from) * ease(k);
    const s = k === 1 ? toStr : pre + v.toFixed(decimals) + post;
    written.set(textNode, s);
    textNode.nodeValue = s;
    if (k === 1) goal.delete(textNode);
    else running.set(textNode, requestAnimationFrame(frame));
  };
  running.set(textNode, requestAnimationFrame(frame));
}

function figTexts(root) {
  const out = [];
  for (const el of root.matches?.(".fig") ? [root] : root.querySelectorAll(".fig")) {
    const tn = [...el.childNodes].find((n) => n.nodeType === 3 && NUM.test(n.nodeValue));
    if (tn) out.push(tn);
  }
  return out;
}

// Count a freshly revealed card's figures up from zero.
function countIn(root) {
  for (const tn of figTexts(root)) { const now = tn.nodeValue; tweenText(tn, 0, now === written.get(tn) ? goal.get(tn) ?? now : now, 1100); };
}

// Watch the whole document: whenever a figure's text changes, glide from the old number.
export function liveNumbers() {
  if (reduced()) return () => {};
  const mo = new MutationObserver((list) => {
    for (const r of list) {
      const tn = r.target;
      if (tn.nodeType !== 3 || !tn.parentElement?.closest(".fig")) continue;
      if (written.get(tn) === tn.nodeValue) continue;
      const old = (r.oldValue || "").match(NUM);
      tweenText(tn, old ? parseFloat(old[0].replace(",", ".")) : 0, tn.nodeValue, 700);
    }
  });
  mo.observe(document.body, { characterData: true, characterDataOldValue: true, subtree: true });
  return () => mo.disconnect();
}

/* ── spotlight + ripple ─────────────────────────────────── */
export function pointerFx() {
  const fine = matchMedia("(hover: hover) and (pointer: fine)").matches;
  const move = (e) => {
    const el = e.target.closest?.(".card, .tile, .panel, .btn, .chip");
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty("--mx", `${e.clientX - r.left}px`);
    el.style.setProperty("--my", `${e.clientY - r.top}px`);
  };
  const down = (e) => {
    if (reduced()) return;
    const el = e.target.closest?.(".btn, .chip, .hud-btn");
    if (!el || el.disabled) return;
    const r = el.getBoundingClientRect();
    const s = document.createElement("span");
    const size = Math.max(r.width, r.height) * 2.2;
    s.className = "ripple";
    s.style.cssText = `width:${size}px;height:${size}px;left:${e.clientX - r.left - size / 2}px;top:${e.clientY - r.top - size / 2}px`;
    el.appendChild(s);
    s.addEventListener("animationend", () => s.remove(), { once: true });
  };
  if (fine) addEventListener("pointermove", move, { passive: true });
  addEventListener("pointerdown", down, { passive: true });
  return () => { removeEventListener("pointermove", move); removeEventListener("pointerdown", down); };
}

/* ── page transitions ───────────────────────────────────── */
// Runs `update` inside a view transition; `dir` (+1 / -1) picks the slide direction.
export function pageTransition(update, dir = 1) {
  if (!document.startViewTransition || reduced()) { update(); return; }
  document.documentElement.dataset.dir = dir < 0 ? "back" : "fwd";
  document.startViewTransition(() => { update(); flushSync(); });
}
