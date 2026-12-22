// The hangar's moving parts: one clock, one camera, and everything you can press.
// Hangar.svelte owns the words and numbers; this only reads them off the page or through update().
import { createStage } from "./stage.js";
import { SFX } from "./sfx.js";
import { PLACES } from "./data.js";
import hangar from "./art/hangar.webp";
import hangarD from "./art/hangar_d.webp";
import core from "./art/core.webp";
import coreD from "./art/core_d.webp";
import squad from "./art/squad.webp";
import squadD from "./art/squad_d.webp";
import cockpit from "./art/cockpit.webp";
import cockpitD from "./art/cockpit_d.webp";
import table from "./art/table.webp";
import tableD from "./art/table_d.webp";
import sky from "./art/sky.webp";
import skyD from "./art/sky_d.webp";
import filmSrc from "./art/launch.mp4";

// px: where the subject is, so narrow windows crop around it. fog, rays, warm: the air in that room.
const PLATES = {
  hangar: { src: hangar, depth: hangarD, px: .655, py: .5, fog: 1, rays: 1, warm: 1 },
  core: { src: core, depth: coreD, px: .645, fog: .45, warm: 1.2 },
  squad: { src: squad, depth: squadD, px: .5, fog: 1, rays: 0, warm: .9 },
  cockpit: { src: cockpit, depth: cockpitD, px: .8, fog: .22, warm: .35 },
  table: { src: table, depth: tableD, px: .69, fog: .6, warm: .5 },
  sky: { src: sky, depth: skyD, px: .67, fog: .28, warm: .7 },
};
const ORDER = PLACES.map((p) => p.id), NAMES = Object.fromEntries(PLACES.map((p) => [p.id, p.name]));
const PLATE = { hangar: "hangar", core: "core", squad: "squad", history: "cockpit", visitors: "table", sky: "sky" };
const KANJI = { hangar: "格納庫", core: "炉心", squad: "部隊", history: "航跡", visitors: "来訪", sky: "発進" };
const BAY = [.081, .247, .416, .5875, .753, .916], COLOR = ["#8fc98a", "#ff6f58", "#7fa8ff", "#ffc63d", "#c49bff", "#7fe0d2"];
// Where the next place is inside the current painting, so the camera flies at the right thing.
const DOOR = {
  "hangar>core": [.655, .262], "hangar>history": [.655, .175], "hangar>squad": [.4, .62], "hangar>visitors": [.2, .66],
  "core>history": [.63, .04], "visitors>core": [.72, .39], "visitors>hangar": [.74, .2], "squad>core": [.5875, .55],
};
const REST = { hangar: [.64, .45], core: [.645, .53], squad: [.5, .62], history: [.42, .45], visitors: [.6, .6], sky: [.62, .45] };
const LINES = {
  hangar: ["Everything is running. Obviously.", "Still running. Still watching it run."], core: ["I have had warmer tea.", "That glow is the whole computer."],
  squad: ["One very small computer. All these robots.", "All standing. None of them asked for a break."], history: ["Drag along the line. I will wait.", "This is the most exciting thing that happened."],
  visitors: ["Other people came to look at it. Why?", "I did not wave."], sky: ["Fine. That was pretty good."],
};
const TROUBLE = { hangar: ["Something broke. It was not me."], core: ["That is too hot. Even for tea."], squad: ["Somebody lay down. Rude."], sky: ["We flew anyway. Go and look at the list."] };
const SILENT = ["No answer. I will keep calling."], NOBODY = ["Nobody came. Good."];
const SPAN = { "15m": 900, "1h": 3600, "6h": 21600, "24h": 86400 };
const FORMAT = {
  temp: (v) => v.toFixed(1) + " °C", cpu: (v) => v.toFixed(0) + "%", mem: (v) => v.toFixed(0) + "%",
  rx: (v) => (v * 8 >= 1e6 ? (v * 8 / 1e6).toFixed(1) + " Mbps" : Math.round(v * 8 / 1e3) + " kbps"),
};
const GLASS = [[.117, .128], [.606, .252], [.606, .632], [.111, .782]]; // the cockpit window's corners

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const small = () => innerWidth <= 832;
const timeOf = (t) => new Date(t * 1000).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
const EASE = { out: (x) => 1 - (1 - x) ** 4, in: (x) => x ** 3, io: (x) => (x < .5 ? 8 * x ** 4 : 1 - (-2 * x + 2) ** 4 / 2), lin: (x) => x };
const store = {
  get(k) { try { return localStorage.getItem("hangar." + k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem("hangar." + k, v); } catch { /* private window */ } },
};

// The CSS matrix that lays a w by h rectangle onto four points.
function homography(w, h, [[x0, y0], [x1, y1], [x2, y2], [x3, y3]]) {
  const sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3, dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2;
  const d = dx1 * dy2 - dx2 * dy1, g = (sx * dy2 - dx2 * sy) / d, k = (dx1 * sy - sx * dy1) / d;
  return `matrix3d(${(x1 - x0 + g * x1) / w},${(y1 - y0 + g * y1) / w},0,${g / w},${(x3 - x0 + k * x3) / h},${(y3 - y0 + k * y3) / h},0,${k / h},0,0,1,0,${x0},${y0},0,1)`;
}

export function createHangar(root, opts) {
  const $ = (s, r = root) => r.querySelector(s), $$ = (s, r = root) => [...r.querySelectorAll(s)];
  const stopper = new AbortController(), signal = stopper.signal;
  const listen = (t, type, fn, o = {}) => t.addEventListener(type, fn, { signal, ...o });
  const title = document.title;
  const D = { slots: [], down: [], trouble: [], failed: [], temp: null }; // filled by update()
  let calm = matchMedia("(prefers-reduced-motion: reduce)").matches, dead = false, byKey = false;

  /* ---- one clock, small tweens ---- */
  const tweens = new Set();
  const tween = (o, to, ms, ease = "out", delay = 0) => new Promise((done) => {
    if (calm) { Object.assign(o, to); return done(); }
    tweens.add({ o, to, from: {}, ms, ease: EASE[ease], at: -delay, done, live: false });
  });
  const stopTweens = (o) => { for (const t of tweens) if (t.o === o && !("power" in t.to)) { tweens.delete(t); t.done(); } };
  const wait = (ms) => new Promise((r) => setTimeout(r, calm ? 0 : ms));
  const later = (fn, ms) => setTimeout(() => !dead && fn(), ms);

  /* ---- stage ---- */
  const canvas = $("canvas"), stage = createStage(canvas, PLATES, { calm: () => calm, signal, keep: opts.keep }), S = stage?.S;
  if (!stage) { canvas.hidden = true; $(".fallback").hidden = false; }
  const DOLLY = .05;
  let at = "hangar", busy = 0, pick = -1, mx = 0, my = 0, drag = 0, tags = [];
  const glass = $(".glass"), rings = $(".rings"), rail = $(".rail"), mark = $(".mark"), sub = $(".sub"), plotEl = $(".plot"), film = $(".film"), video = $("video"), find = $(".find");

  /* ---- things that hang in the picture and follow the camera ---- */
  function readTags() {
    tags = $$("[data-u]").map((el) => ({ el, plate: el.dataset.plate, u: +el.dataset.u, v: +el.dataset.v }));
    const on = pick >= 0 ? "unit" : shownPlace;
    for (const t of tags) t.el.classList.toggle("on", t.el.dataset.on === on);
    hang();
  }
  function hang() {
    if (!stage) return;
    const cur = PLATE[at];
    for (const a of tags) {
      if (a.plate !== cur) continue;
      let [x, y] = stage.project(cur, a.u, a.v);
      if (cur === "squad") x = clamp(x, innerWidth * .085, innerWidth * .915);
      a.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
      a.el.style.visibility = y < 74 ? "hidden" : "";
    }
    if (cur === "cockpit" && !small()) glass.style.transform = homography(1000, 640, GLASS.map((p) => stage.project(cur, p[0], p[1], .5)));
    if (cur === "table") {
      const c = stage.project(cur, .585, .7355), r = stage.project(cur, .919, .7355), b = stage.project(cur, .585, .911);
      rings.style.transform = `translate(${c[0]}px,${c[1]}px) scale(${(r[0] - c[0]) / 100},${(b[1] - c[1]) / 100})`;
    }
    const f = stage.project("hangar", .655, .166);
    $(".flare").style.transform = `translate(${f[0]}px,${f[1]}px)`;
  }
  let last = 0, idle = 0, raf = 0;
  function frame(ms) {
    if (dead) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(.05, (ms - last) / 1000);
    last = ms;
    for (const t of tweens) {
      t.at += dt * 1000;
      if (t.at < 0) continue;
      if (!t.live) { t.live = true; for (const k in t.to) t.from[k] = t.o[k]; }
      const k = Math.min(1, t.at / t.ms), e = t.ease(k);
      for (const n in t.to) t.o[n] = t.from[n] + (t.to[n] - t.from[n]) * e;
      if (k >= 1) { tweens.delete(t); t.done(); }
    }
    if (!S || document.hidden || root.hasAttribute("data-film")) return;
    if (calm) { S.lx = S.ly = S.shake = 0; } else {
      S.time += dt; idle += dt;
      const w = small() ? 1.6 : 1, tx = -mx * .021 + Math.sin(idle * .31) * .0075 * w + drag, ty = -my * .013 + Math.sin(idle * .23 + 1) * .005, k = Math.min(1, dt * 3.4);
      S.lx += (tx - S.lx) * k; S.ly += (ty - S.ly) * k; drag *= .96; S.shake *= Math.pow(.004, dt);
      stage.pace(dt);
    }
    stage.draw(); hang();
  }
  listen(window, "pointermove", (e) => { if (e.pointerType === "mouse") { mx = e.clientX / innerWidth * 2 - 1; my = e.clientY / innerHeight * 2 - 1; } }, { passive: true });
  listen(window, "keydown", () => (byKey = true), { capture: true });
  listen(window, "pointerdown", () => (byKey = false), { capture: true });
  const focus = (el) => el?.focus({ preventScroll: true, focusVisible: byKey });

  /* ---- the pilot, as subtitles ---- */
  let subOff, subTick;
  const said = {};
  function hush() { clearInterval(subTick); clearTimeout(subOff); sub.classList.remove("on"); }
  function say(s) {
    hush(); $("[data-live]").textContent = s; sub.classList.add("on");
    if (calm) { sub.textContent = s; subOff = setTimeout(hush, 4200); return; }
    sub.textContent = ""; SFX.play("radio");
    const w = s.split(" "); let i = 0;
    subTick = setInterval(() => { sub.textContent = w.slice(0, ++i).join(" "); SFX.play("talk", i); if (i >= w.length) { clearInterval(subTick); subOff = setTimeout(hush, 2600); } }, 115);
  }
  const wrong = (k) => ({ hangar: D.trouble.length, core: D.temp >= 75, squad: D.down.length, sky: D.failed.length })[k];
  function quip(k) { const l = !D.checks ? SILENT : k === "visitors" && !tags.some((t) => t.el.dataset.on === "visitors") ? NOBODY : (wrong(k) && TROUBLE[k]) || LINES[k], i = said[k] = ((said[k] ?? -1) + 1) % l.length; say(l[i % l.length]); }

  /* ---- going places ---- */
  let shownPlace = null;
  const heat = () => S && (S.heat = clamp(((D.temp ?? 45) - 48) / 30));
  function placeMark() { const b = $(`.go[data-go="${root.dataset.at}"]`); if (b) { mark.style.width = b.offsetWidth + "px"; mark.style.translate = b.offsetLeft + "px 0"; } }
  function show(k) { shownPlace = k; $$("[data-on]").forEach((e) => e.classList.toggle("on", e.dataset.on === k)); if (k === "history") plot(true); }
  function settle(k) { at = k; if (S) Object.assign(S, { a: PLATE[k], b: null, mix: 0, zA: 1, dA: DOLLY, fA: REST[k], warp: 0, lit: 0, panA: 0 }); }
  function label(k) { root.dataset.at = k; $$(".go").forEach((b) => (b.dataset.go === k ? b.setAttribute("aria-current", "true") : b.removeAttribute("aria-current"))); placeMark(); document.title = (NAMES[k] ?? "Launch") + ", Homelab"; }
  function unpicked() { pick = -1; opts.onpick(-1); delete root.dataset.pick; delete root.dataset.side; }

  async function go(k, { push = true, quiet = false } = {}) {
    if (!PLATE[k] || root.hasAttribute("data-film")) return;
    if (k === at && !S?.b) return pick >= 0 ? unpick() : undefined;
    if (document.activeElement?.closest(".rail")) focus($(`.rail .go[data-go="${k}"]`));
    const id = ++busy, from = at, dir = Math.sign(ORDER.indexOf(k) - ORDER.indexOf(from));
    show(null); unpicked();
    if (push) history.pushState({ k }, "", "#homelab/" + k);
    label(k);
    if (!stage) { at = k; show(k); return; }
    await stage.need(PLATE[k]).catch(() => {});
    if (id !== busy) return;
    if (calm) { settle(k); show(k); if (!quiet) quip(k); return; }
    if (S.b) { S.a = S.b; Object.assign(S, { zA: S.zB, dA: S.dB, fA: S.fB, panA: 0 }); }
    stopTweens(S); SFX.play("fly", dir);
    const w = $(".word"); w.textContent = KANJI[k]; w.classList.remove("on"); void w.offsetWidth; w.classList.add("on");
    Object.assign(S, { b: PLATE[k], mix: 0, fA: DOOR[from + ">" + k] || [.5 + dir * .3, .5], fB: REST[k], zB: 1.5, dB: .75, panB: 0, lit: 0 });
    tween(S, { zA: 2.5, dA: 1.25 }, 780, "in");
    tween(S, { warp: 1 }, 380, "in").then(() => id === busy && tween(S, { warp: 0 }, 520));
    tween(S, { mix: 1 }, 520, "io", 230);
    tween(S, { zB: 1, dB: DOLLY }, 1150, "out", 240);
    setTimeout(() => { if (id === busy) { S.shake = .55; at = k; show(k); } }, 610);
    setTimeout(() => { if (id === busy) { stopTweens(S); settle(k); } }, 1420);
    if (!quiet) setTimeout(() => id === busy && quip(k), 1250);
  }
  function step(d) {
    if (pick >= 0) { let i = pick; do i = (i + d + 6) % 6; while (!D.slots[i]); return choose(i); }
    if (at === "sky") return;
    const i = ORDER.indexOf(at) + d;
    if (i < 0 || i >= ORDER.length) { SFX.play("denied"); if (S && !calm) S.shake = .25; return; }
    go(ORDER[i]);
  }

  /* ---- services: walk up to one robot ---- */
  function choose(i) {
    if (!D.slots[i]) return;
    const left = BAY[i] < .5, u = D.slots[i];
    pick = i; opts.onpick(i); root.dataset.pick = i; root.dataset.side = left ? "r" : "l";
    show("unit"); $(".unit").style.setProperty("--c", u.ok ? COLOR[i] : "var(--bad)");
    if (u.ok) { SFX.play("servo", 1); SFX.play("ok", i); } else SFX.play("denied");
    if (S) {
      const z = small() ? 1.25 : 1.9, tx = small() ? .5 : left ? .3 : .7, F = stage.fit("squad", 0), sx = F[0] + tx * F[2], sy = F[1] + (small() ? .3 : .52) * F[3];
      const fx = clamp((BAY[i] - sx / z) / (1 - 1 / z)), fy = clamp(((small() ? .62 : .68) - sy / z) / (1 - 1 / z));
      stopTweens(S); Object.assign(S, { a: "squad", b: null, mix: 0, warp: 0, fA: [...S.fA] });
      tween(S.fA, { 0: fx, 1: fy }, 900);
      tween(S, { zA: z, dA: .12, lit: 1, litx: BAY[i], litw: .1, panA: small() ? BAY[i] - .5 : 0 }, 900);
    }
    focus($("[data-back]"));
  }
  function unpick() {
    const was = pick;
    unpicked(); show("squad"); SFX.play("close");
    if (S) { stopTweens(S); S.fA = [...S.fA]; tween(S.fA, { 0: .5, 1: .62 }, 800); tween(S, { zA: 1, dA: DOLLY, lit: 0, panA: 0 }, 800); }
    focus($(`${small() ? ".slist" : ".bays"} [data-unit="${was}"]`));
  }
  const spotlight = (e, v) => { const b = e.target.closest?.("[data-unit]"); if (b && S && pick < 0 && at === "squad") { S.litx = BAY[b.dataset.unit]; S.litw = .1; tween(S, { lit: v }, 260); } };

  /* ---- history: the line on the cockpit glass ---- */
  let C = { hist: null, metric: "temp", range: "24h", events: [], live: null, open: true }, points = [], aimed = null, lastTick = 0, keyAt = 1000;
  const cur = $(".cur"), nowEl = $("[data-now]"), whenEl = $("[data-when]");
  const spanEnd = () => C.hist?.t.at(-1) ?? Date.now() / 1000;
  function plot(draw) {
    const K = C.metric, span = SPAN[C.range], end = spanEnd(), t0 = end - span, raw = [], line = [];
    C.hist?.t.forEach((t, i) => t >= t0 && C.hist[K][i] != null && raw.push([t, C.hist[K][i]]));
    const n = Math.max(1, Math.ceil(raw.length / 240));
    for (let i = 0; i < raw.length; i += n) { const c = raw.slice(i, i + n); line.push([c[c.length >> 1][0], c.reduce((s, p) => s + p[1], 0) / c.length]); }
    points = [];
    $(".nochart").hidden = line.length > 1 || !C.hist;
    if (line.length > 1) {
      let lo = Math.min(...line.map((p) => p[1])), hi = Math.max(...line.map((p) => p[1]));
      if (K !== "temp") lo = 0;
      const g = (hi - lo || 1) * .14; hi += g; if (K === "temp") lo -= g;
      points = line.map(([t, v]) => [(t - t0) / span * 1000, 300 - (v - lo) / (hi - lo) * 300, t, v]);
    }
    const d = points.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + "," + p[1].toFixed(1)).join("");
    $(".trace").setAttribute("d", d);
    $(".area").setAttribute("d", d && d + `L${points.at(-1)[0]},300L${points[0][0]},300Z`);
    if (draw) { plotEl.classList.remove("draw"); void plotEl.offsetWidth; plotEl.classList.add("draw"); }
    $(".axis").replaceChildren(...[0, .5, 1].map((k) => Object.assign(document.createElement("span"), { textContent: k === 1 ? "Now" : timeOf(t0 + span * k) })));
    $("[data-evts]").replaceChildren(...C.events.filter((v) => v.t > t0 && v.t <= end + 60).map((v) => {
      const b = Object.assign(document.createElement("button"), { type: "button", className: "evt" });
      b.dataset.ev = v.id; b.style.left = clamp((v.t - t0) / span, .02, .98) * 100 + "%"; b.setAttribute("aria-label", `${v.title}, ${v.clock}`);
      return b;
    }));
    if (aimed == null) rest();
  }
  function rest() { aimed = null; const v = C.live?.[C.metric]; nowEl.textContent = v != null ? FORMAT[C.metric](v) : ""; whenEl.textContent = v != null ? "right now" : ""; cur.hidden = true; }
  function aim(x) {
    if (!points.length) return;
    const q = points.reduce((a, p) => (Math.abs(p[0] - x) < Math.abs(a[0] - x) ? p : a));
    nowEl.textContent = FORMAT[C.metric](q[3]); whenEl.textContent = "at " + timeOf(q[2]);
    cur.hidden = false; cur.style.left = q[0] / 10 + "%"; $("i", cur).style.top = `calc(${q[1] / 3}% - 8px)`;
    if (performance.now() - lastTick > 34 && aimed !== q[2]) { lastTick = performance.now(); SFX.play("tick", 1 - q[1] / 300); }
    aimed = q[2];
  }
  function point(e) {
    const b = e.target.closest?.(".evt");
    if (b) { const v = C.events.find((x) => x.id === b.dataset.ev); if (v) { aim((v.t - spanEnd() + SPAN[C.range]) / SPAN[C.range] * 1000); whenEl.textContent = `${v.title}, ${v.clock}`; } return; }
    const r = plotEl.getBoundingClientRect(); // on the tilted glass only offsetX follows the picture
    aim(small() ? (e.clientX - r.left) / r.width * 1000 : e.offsetX / plotEl.offsetWidth * 1000);
  }
  listen(plotEl, "pointermove", point); listen(plotEl, "pointerdown", point); listen(plotEl, "pointerleave", rest); listen(plotEl, "blur", rest);
  listen(plotEl, "focusin", (e) => e.target.closest(".evt") && point(e));
  listen(plotEl, "keydown", (e) => {
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!d || e.target !== plotEl) return;
    e.preventDefault(); e.stopPropagation(); keyAt = clamp(keyAt + d * 20, 0, 1000); aim(keyAt);
  });

  /* ---- launch ---- */
  let filmEnd = null, filmUrl = null;
  async function launch() {
    if (filmEnd || at === "sky" || root.hasAttribute("data-cold") || root.hasAttribute("data-film")) return;
    const id = ++busy;
    show(null); hush(); stopTweens(S || {}); if (S?.b) settle(at); unpicked();
    const fresh = opts.refresh();
    if (stage) await stage.need("sky").catch(() => {});
    if (id !== busy) return;
    if (!calm) {
      const movie = loadFilm();
      SFX.play("alarm"); $(".siren").classList.add("on"); rail.inert = true;
      if (S) { S.shake = .8; tween(S, { zA: 1.16, dA: .3 }, 1500, "in"); }
      await wait(1450); $(".siren").classList.remove("on");
      if (id !== busy) { rail.inert = false; return; }
      if (await Promise.race([movie, wait(2500).then(() => false)])) {
        if (dead) return;
        root.dataset.film = ""; film.hidden = false; video.currentTime = 0; video.muted = !SFX.on; video.volume = .9; focus($("[data-skip]"));
        await new Promise((r) => { filmEnd = r; video.onended = r; video.play().catch(() => { video.muted = true; video.play().catch(r); }); });
        filmEnd = null; video.pause(); film.hidden = true; delete root.dataset.film;
      }
      rail.inert = false; if (dead) return;
      SFX.play("blast");
    }
    history.pushState({ k: "sky" }, "", "#homelab/launch"); label("sky"); settle("sky");
    if (S && !calm) { Object.assign(S, { flash: 1, zA: 1.7, dA: .9, warp: .9, shake: 1 }); tween(S, { flash: 0 }, 900); tween(S, { warp: 0 }, 1300); tween(S, { zA: 1, dA: .08 }, 2600); }
    await Promise.all([wait(1500), fresh]);
    if (id !== busy || dead) return;
    const verdict = $("[data-verdict]"); verdict.textContent = "Checking";
    $$(".done li").forEach((l) => l.classList.remove("in")); show("sky"); await wait(500);
    const li = $$(".done li");
    for (let i = 0; i < li.length; i++) { if (id !== busy || dead) return; li[i].classList.add("in"); SFX.play(li[i].querySelector(".no") ? "denied" : "ok", i); await wait(330); }
    if (id !== busy || dead) return;
    const bad = D.failed.length;
    verdict.textContent = !li.length ? "No answer." : bad ? `${bad} to look at.` : "All clear.";
    SFX.play(bad || !li.length ? "slam" : "win"); quip("sky"); focus($("[data-home]"));
  }
  // Fetched whole: Safari only plays from a server that can send pieces, and this one can't.
  async function loadFilm() {
    try { if (!filmUrl) { filmUrl = URL.createObjectURL(new Blob([await (await fetch(filmSrc, { signal })).arrayBuffer()], { type: "video/mp4" })); video.src = filmUrl; } return true; } catch { return false; }
  }

  /* ---- find anything ---- */
  const fi = $("input", find), fl = $("ul", find);
  let hits = [], hi = 0;
  const everything = () => [
    ...ORDER.map((k) => ({ t: NAMES[k], s: "Homelab", f: () => go(k) })),
    ...D.slots.flatMap((u, i) => (u ? [{ t: u.name, s: u.ok ? "Service" : "Service, down", k: u.desc, f: () => { if (at === "squad") choose(i); else { go("squad", { quiet: true }); later(() => at === "squad" && choose(i), calm ? 60 : 1450); } } }] : [])),
    { t: "Launch", s: "Go through every check", k: "check test cutscene", f: launch }, { t: "Sound on or off", s: "Setting", k: "mute audio", f: () => sound(!SFX.on) }, { t: "Pause or play motion", s: "Setting", k: "animation", f: () => motion(!calm) },
    ...opts.sections.filter((s) => s.id !== "homelab").map((s) => ({ t: s.label, s: "Page", f: () => (location.hash = s.id) })),
  ];
  function filter() {
    const q = fi.value.trim().toLowerCase();
    const rank = (a) => { const t = a.t.toLowerCase(); return t.startsWith(q) ? 0 : t.includes(q) ? 1 : (" " + (a.k || "") + " " + a.s).toLowerCase().includes(" " + q) ? 2 : 9; };
    hits = everything().filter((a) => !q || rank(a) < 9); if (q) hits.sort((a, b) => rank(a) - rank(b));
    hi = 0; list();
  }
  function list() {
    fl.replaceChildren(...hits.map((a, i) => {
      const l = Object.assign(document.createElement("li"), { id: "hg-h" + i, textContent: a.t });
      l.setAttribute("role", "option"); l.setAttribute("aria-selected", i === hi); l.append(Object.assign(document.createElement("small"), { textContent: a.s }));
      return l;
    }));
    if (!hits.length) fl.append(Object.assign(document.createElement("li"), { className: "none", textContent: "Nothing called that here." }));
    fi.setAttribute("aria-activedescendant", hits.length ? "hg-h" + hi : ""); $("#hg-h" + hi)?.scrollIntoView({ block: "nearest" });
  }
  function openFind() { if (root.hasAttribute("data-cold") || root.hasAttribute("data-film")) return; SFX.play("open"); fi.value = ""; filter(); find.showModal(); fi.focus(); }
  function run(i) { const a = hits[i]; if (!a) return SFX.play("denied"); find.close(); SFX.play("press"); a.f(); }
  listen(fi, "input", () => { SFX.play("tick", .6); filter(); });
  listen(fi, "keydown", (e) => {
    if ((e.key === "ArrowDown" || e.key === "ArrowUp") && hits.length) { e.preventDefault(); hi = (hi + (e.key === "ArrowDown" ? 1 : -1) + hits.length) % hits.length; SFX.play("hover", hi % 6); list(); }
    if (e.key === "Enter") { e.preventDefault(); run(hi); }
    if (e.key === "Escape") find.close();
    e.stopPropagation();
  });

  /* ---- sound and motion ---- */
  const sb = $("[data-snd]"), mb = $("[data-still]");
  async function sound(v, keep = true) {
    await SFX.set(v); if (dead) return SFX.set(false);
    root.dataset.sound = v ? "on" : "off"; sb.setAttribute("aria-pressed", v); $(".lbl", sb).textContent = v ? "Sound on" : "Sound off"; sb.title = v ? "Turn sound off" : "Turn sound on";
    if (keep) store.set("sound", v ? "on" : "off");
    if (v) SFX.play("open");
  }
  function motion(v) {
    calm = v; root.classList.toggle("calm", v); mb.setAttribute("aria-pressed", v); $(".lbl", mb).textContent = mb.title = v ? "Play motion" : "Pause motion";
    if (!v) return;
    tweens.forEach((t) => { Object.assign(t.o, t.to); t.done(); }); tweens.clear();
    if (S) { S.warp = S.flash = S.shake = 0; if (S.power > 0) S.power = 9; if (S.b) settle(root.dataset.at in PLATE ? root.dataset.at : at); }
  }

  /* ---- everything you can press ---- */
  const setMenu = (v) => { opts.onmenu(v); SFX.play(v ? "open" : "close"); };
  listen(root, "click", (e) => {
    if (e.target === find) return find.close();
    const row = e.target.closest("#hg-fl li[id]"); if (row) return run(+row.id.slice(4));
    const b = e.target.closest("button"); if (!b) return;
    const d = b.dataset;
    if ("go" in d) { if (d.go === at && pick < 0) return quip(at); SFX.play("press"); go(d.go); }
    else if ("unit" in d) choose(+d.unit);
    else if ("man" in d) { SFX.play("ok", tags.findIndex((t) => t.el.contains(b)) % 6); opts.onwho(d.man); }
    else if ("back" in d) unpick();
    else if ("nextunit" in d) step(1);
    else if ("launch" in d) { SFX.play("press"); launch(); }
    else if ("skip" in d) filmEnd?.();
    else if ("home" in d) { SFX.play("press"); go("hangar"); }
    else if ("find" in d) openFind();
    else if ("snd" in d) sound(!SFX.on);
    else if ("still" in d) { SFX.play("press"); motion(!calm); }
    else if ("menu" in d) setMenu(b.getAttribute("aria-expanded") !== "true");
    else if ("power" in d) sound(true).then(() => powerOn(true));
    else if ("hush" in d) { sound(false); powerOn(true); }
    else SFX.play("press");
  });
  let hovered = null;
  listen(root, "pointerover", (e) => {
    if (e.pointerType === "touch") return;
    const b = e.target.closest("button,a,summary");
    if (b === hovered) return;
    if (hovered) spotlight({ target: hovered }, 0);
    hovered = b;
    if (b) { SFX.play("hover", [...(b.parentElement?.children || [])].indexOf(b) % 6); spotlight({ target: b }, .85); if (b.dataset.man) opts.onwho(b.dataset.man); }
  });
  listen(root, "focusin", (e) => { spotlight(e, .85); const m = e.target.closest("[data-man]"); if (m) opts.onwho(m.dataset.man); });
  listen(root, "focusout", (e) => spotlight(e, 0));
  listen(window, "keydown", (e) => {
    if (find.open) return;
    if (e.key === "Escape") { if (filmEnd) return filmEnd(); if ($(".top nav").classList.contains("open")) return setMenu(false); if (pick >= 0) return unpick(); if (at === "sky") go("hangar"); return; }
    if (root.hasAttribute("data-cold") || root.hasAttribute("data-film") || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === "/" || ((e.ctrlKey || e.metaKey) && k === "k")) { e.preventDefault(); return openFind(); }
    if (e.ctrlKey || e.metaKey) return;
    if (/^[1-5]$/.test(k)) go(ORDER[k - 1]);
    else if (k === "arrowright") step(1);
    else if (k === "arrowleft") step(-1);
    else if (k === "l") launch();
    else if (k === "m") sound(!SFX.on);
  });
  let turn = 0, turned = 0, turnOff;
  listen(root, "wheel", (e) => {
    if (e.ctrlKey || find.open || root.hasAttribute("data-film") || root.hasAttribute("data-cold") || e.target.closest(".log,.vlist")) return;
    const n = performance.now(); if (n - turned < 1050) return;
    turn += e.deltaY + e.deltaX; clearTimeout(turnOff); turnOff = setTimeout(() => (turn = 0), 220);
    if (Math.abs(turn) > 70) { const d = Math.sign(turn); turn = 0; turned = n; step(d); }
  }, { passive: true });
  let tx = null, ty = 0;
  listen(root, "touchstart", (e) => { tx = e.target.closest(".plot,.log,.vlist,dialog,.film") ? null : e.touches[0].clientX; ty = e.touches[0].clientY; }, { passive: true });
  listen(root, "touchmove", (e) => { if (tx != null) drag = clamp((e.touches[0].clientX - tx) / innerWidth, -1, 1) * -.05; }, { passive: true });
  listen(root, "touchend", (e) => {
    if (tx == null) return;
    const dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty; tx = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.6 && !root.hasAttribute("data-cold")) step(dx < 0 ? 1 : -1);
  });
  listen(window, "popstate", () => {
    const [page, k] = location.hash.slice(1).split("/");
    if (page === "homelab") { if (filmEnd) filmEnd(); go(ORDER.includes(k) ? k : "hangar", { push: false }); }
  });
  listen(window, "resize", placeMark);

  /* ---- cold start ---- */
  async function powerOn(first) {
    delete root.dataset.cold; $(".cold").hidden = true; store.set("seen", "1");
    const k = location.hash.split("/")[1], start = ORDER.includes(k) ? k : "hangar", id = busy;
    if (start !== "hangar") { if (S) S.power = 9; settle("hangar"); label("hangar"); return go(start, { push: false }); }
    label("hangar"); requestAnimationFrame(placeMark);
    if (!S || calm) { if (S) S.power = 9; show("hangar"); quip("hangar"); return; }
    const gap = first ? 250 : 120;
    S.power = 0; tween(S, { power: 5.2 }, gap * 5.2, "lin").then(() => (S.power = 9));
    for (let i = 0; i < 5; i++) later(() => { SFX.play("lamp", i); S.shake = .22; }, i * gap);
    S.zA = 1.3; S.fA = REST.hangar; tween(S, { zA: 1, dA: DOLLY }, gap * 5 + 1900, "out", 200);
    await wait(gap * 5 + 40);
    if (first) { SFX.play("eyes"); await wait(960); }
    if (dead) return;
    $(".flare").classList.add("on"); S.shake = .4;
    if (id === busy) { show("hangar"); later(() => at === "hangar" && id === busy && quip("hangar"), 900); }
  }
  async function start() {
    motion(calm); readTags();
    if (stage) { Object.assign(S, { a: "hangar", fA: REST.hangar, dA: DOLLY, power: 0 }); await stage.need("hangar").catch(() => {}); }
    if (dead) return;
    raf = requestAnimationFrame(frame);
    // After the first visit the lights just come on. Sound waits for a first click if the browser wants one.
    if (store.get("seen")) {
      const wants = store.get("sound") !== "off", awake = navigator.userActivation?.hasBeenActive;
      if (wants && awake) await sound(true);
      powerOn(false);
      if (wants && !awake) { const once = new AbortController(), f = () => { once.abort(); if (!SFX.on && store.get("sound") !== "off") sound(true); }; for (const t of ["pointerdown", "keydown"]) listen(window, t, f, { signal: AbortSignal.any?.([signal, once.signal]) ?? signal, once: true }); }
    }
    if (stage) for (const k of ["core", "squad", "cockpit", "table", "sky"]) { await new Promise((r) => setTimeout(r, 160)); if (dead) return; await stage.need(k).catch(() => {}); }
    root.dataset.loaded = "";
  }
  start();

  let known = null;
  return {
    // Fresh numbers. A problem that wasn't there a moment ago is announced.
    update(d) {
      Object.assign(D, d); heat(); readTags();
      if (S) S.down = Array.from({ length: 6 }, (_, i) => (d.slots[i]?.ok ? 0 : 1));
      if (pick >= 0) { if (d.slots[pick]) $(".unit").style.setProperty("--c", d.slots[pick].ok ? COLOR[pick] : "var(--bad)"); else unpick(); }
      const names = new Set(d.trouble.map((t) => t.title)), fresh = d.trouble.find((t) => known && !known.has(t.title));
      if (fresh && !root.hasAttribute("data-cold") && !root.hasAttribute("data-film")) { SFX.play("alarm"); if (S && !calm) S.shake = .4; say(fresh.title + "."); }
      known = names;
    },
    chart(c) {
      const redraw = c.metric !== C.metric || c.range !== C.range || c.open !== C.open || (!!c.hist && !C.hist);
      if (redraw) aimed = null;
      C = c; if (shownPlace === "history" && c.open) plot(redraw && !!c.hist);
    },
    tags: readTags,
    debug: { go, choose, launch, SFX, stage, sound },
    destroy() {
      dead = true; busy++; cancelAnimationFrame(raf); stopper.abort(); hush(); tweens.forEach((t) => t.done()); tweens.clear(); filmEnd?.(); video.pause();
      if (filmUrl) URL.revokeObjectURL(filmUrl);
      SFX.set(false); stage?.free(); document.title = title;
    },
  };
}
