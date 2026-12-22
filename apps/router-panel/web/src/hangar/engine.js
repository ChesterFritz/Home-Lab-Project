// The world's moving parts: one clock, one camera, and everything you can press.
// World.svelte and the rooms own the words and numbers; this only reads them off the page or through update().
import { createStage } from "./stage.js";
import { SFX } from "./sfx.js";
import { PLATES, DOORS, PAGES, PLACE, KEYS, pageOf, fromHash } from "./places.js";
import filmSrc from "./art/launch.mp4";

const BAY = [.081, .247, .416, .5875, .753, .916], COLOR = ["#8fc98a", "#ff6f58", "#7fa8ff", "#ffc63d", "#c49bff", "#7fe0d2"];
const SILENT = ["No answer. I will keep calling."];
const GLASS = [[.117, .128], [.606, .252], [.606, .632], [.111, .782]]; // the cockpit window's corners
const SKY = "homelab/sky";

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const small = () => innerWidth <= 832;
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
  const mood = { sleep: 0, alert: 0, glow: 0, snow: 0, boost: 0 }; // what the live numbers do to the paintings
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
  const paint = () => { if (!stage) { const f = $(".fallback"); canvas.hidden = true; f.hidden = false; f.style.backgroundImage = `url(${PLATES[PLACE[at].plate].src})`; } };
  const DOLLY = .05;
  let at = fromHash(location.hash), busy = 0, pick = -1, mx = 0, my = 0, drag = 0, tags = [];
  const rail = $(".rail"), mark = $(".mark"), sub = $(".sub"), film = $(".film"), video = $("video"), find = $(".find");

  /* ---- things that hang in the picture and follow the camera ---- */
  let glass = null, rings = null, lines = [], floor = 1e4; // labels stop where the words begin on a phone
  function readTags() {
    tags = $$("[data-u]").map((el) => ({ el, pin: el.querySelector(".pin"), w: el.querySelector(".pin")?.offsetWidth, plate: el.dataset.plate, u: +el.dataset.u, v: +el.dataset.v }));
    lines = $$("[data-line]").map((el) => ({ el, plate: el.dataset.plate, pts: el.dataset.line.split(" ").map((p) => p.split(",").map(Number)) }));
    glass = $(".glass"); rings = $(".rings");
    const on = pick >= 0 ? "unit" : shownPlace;
    for (const el of $$("[data-on]")) el.classList.toggle("on", el.dataset.on === on);
    const p = small() && $(".pane.on"); floor = p ? p.getBoundingClientRect().top - 16 : innerHeight - 96;
    hang();
  }
  function hang() {
    if (!stage) return;
    const cur = PLACE[at].plate, W = innerWidth, H = innerHeight;
    for (const a of tags) {
      if (a.plate !== cur) continue;
      let [x, y] = stage.project(cur, a.u, a.v);
      if (cur === "squad") x = clamp(x, W * .085, W * .915);
      a.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
      // A label that would leave the window opens to the other side.
      if (a.pin) { a.side ??= a.pin.classList.contains("lft"); a.pin.classList.toggle("lft", a.side ? x - a.w + 22 >= 4 || x + a.w - 22 > W : x + a.w - 22 > W - 4); }
      a.el.style.visibility = y < 74 || x < 0 || x > W || y > floor ? "hidden" : "";
    }
    for (const l of lines) if (l.plate === cur) l.el.setAttribute("d", l.pts.map(([u, v], i) => { const p = stage.project(cur, u, v); return (i ? "L" : "M") + p[0].toFixed(1) + "," + p[1].toFixed(1); }).join(""));
    if (cur === "cockpit" && glass && !small()) glass.style.transform = homography(1000, 640, GLASS.map((p) => stage.project(cur, p[0], p[1], .5)));
    if (cur === "table" && rings) {
      const c = stage.project(cur, .585, .7355), r = stage.project(cur, .919, .7355), b = stage.project(cur, .585, .911);
      rings.style.transform = `translate(${c[0]}px,${c[1]}px) scale(${(r[0] - c[0]) / 100},${(b[1] - c[1]) / 100})`;
    }
    if (flareAt?.plate === cur) { const f = stage.project(cur, ...flareAt.p); flare.style.transform = `translate(${f[0]}px,${f[1]}px)`; }
  }
  // a burst of light on something in the picture
  const flare = $(".flare"); let flareAt = { plate: "hangar", p: [.655, .166] };
  function burst(plate, u, v, sound) { if (sound) SFX.play(sound); if (calm || PLACE[at].plate !== plate) return; flareAt = { plate, p: [u, v] }; hang(); flare.classList.remove("on"); void flare.offsetWidth; flare.classList.add("on"); S && (S.shake = Math.max(S.shake, .3)); }
  let last = 0, idle = 0, raf = 0, frames = 0;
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
    if (++frames % 20 === 0) readTags(); // live lists come and go
    if (!S || document.hidden || root.hasAttribute("data-film")) return;
    { const k = calm ? 1 : Math.min(1, dt * 2.2); for (const n of ["sleep", "alert", "glow", "snow"]) S[n] += (mood[n] - S[n]) * k; }
    if (calm) { S.lx = S.ly = S.shake = 0; } else {
      if (mood.boost && PLACE[at].plate === "sky" && !S.b) { S.warp += (.42 - S.warp) * Math.min(1, dt * 2); S.shake = Math.max(S.shake, .12); } else if (!S.b && S.warp && ![...tweens].some((t) => t.o === S)) S.warp = S.warp < .01 ? 0 : S.warp * Math.pow(.05, dt);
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
  function quip(k, tries = 0) { const p = PLACE[k], v = opts.values()[k]; if (v?.wait && tries < 4) return void later(() => at === k && quip(k, tries + 1), 700); const l = v?.wait ? SILENT : (v?.bad && p.bad) || p.lines, i = said[k] = ((said[k] ?? -1) + 1) % l.length; say(l[i % l.length]); }

  /* ---- going places ---- */
  let shownPlace = null, room = null;
  const heat = () => S && (S.heat = clamp(((D.temp ?? 45) - 48) / 30));
  function placeMark() { const b = $(`.go[data-go="${root.dataset.at}"]`); mark.style.opacity = b ? 1 : 0; if (b) { mark.style.width = b.offsetWidth + "px"; mark.style.translate = b.offsetLeft + "px 0"; } }
  function show(k) { shownPlace = k; $$("[data-on]").forEach((e) => e.classList.toggle("on", e.dataset.on === k)); }
  // Where the camera stands for a place, in this window.
  function camera(k) {
    const { plate, cam: c } = PLACE[k], upright = innerWidth <= 832 && innerWidth < innerHeight, p = PLATES[plate];
    if (!stage) return { f: [.5, .5], z: 1, pan: 0 };
    if (!c) return { f: [...p.door], z: 1, pan: 0 };
    const z = upright ? 1 + (c.z - 1) * .55 : c.z, pan = upright ? c.u - (p.px ?? .5) : 0, F = stage.fit(plate, pan);
    const sx = F[0] + (upright ? .5 : c.tx) * F[2], sy = F[1] + (upright ? .26 : c.ty) * F[3];
    return { f: [clamp((c.u - sx / z) / (1 - 1 / z)), clamp((c.v - sy / z) / (1 - 1 / z))], z, pan };
  }
  function settle(k) { at = k; const c = camera(k); if (S) Object.assign(S, { a: PLACE[k].plate, b: null, mix: 0, zA: c.z, dA: DOLLY, fA: c.f, warp: 0, lit: 0, panA: c.pan }); paint(); SFX.room(!!PLATES[PLACE[k].plate].out); }
  function label(k) { const p = PLACE[k]; Object.assign(root.dataset, { at: k, place: p.id, page: p.page, shade: p.shade }); opts.onplace(k); requestAnimationFrame(placeMark); document.title = `${p.name}, ${pageOf(p.page).label}`; }
  function unpicked() { pick = -1; opts.onpick(-1); delete root.dataset.pick; delete root.dataset.side; }
  // Put the right page's words on screen, then find everything that hangs in the picture.
  async function enter(k) { if (room !== PLACE[k].page) { room = PLACE[k].page; await opts.onroom(room); } readTags(); }

  async function go(k, { push = true, quiet = false } = {}) {
    if (!k.includes("/")) k = fromHash(k);
    if (!PLACE[k] || root.hasAttribute("data-film")) return;
    if (k === at && !S?.b && shownPlace) return pick >= 0 ? unpick() : undefined;
    if (document.activeElement?.closest(".rail")) focus($(`.rail .go[data-go="${k}"]`));
    const id = ++busy, from = at, to = PLACE[k], dir = Math.sign(KEYS.indexOf(k) - KEYS.indexOf(from)) || 1;
    show(null); hush(); unpicked();
    if (push) history.pushState({ k }, "", "#" + k);
    label(k);
    if (!stage) { at = k; paint(); await enter(k); if (id === busy) show(k); return; }
    await stage.need(to.plate).catch(() => {});
    if (id !== busy) return;
    if (calm) { settle(k); await enter(k); if (id !== busy) return; show(k); if (!quiet) quip(k); return; }
    if (S.b) { Object.assign(S, { a: S.b, b: null, mix: 0, zA: S.zB, dA: S.dB, fA: S.fB, panA: S.panB }); }
    stopTweens(S); stopTweens(S.fA); S.fA = [...S.fA];
    const c = camera(k), out = !!PLATES[to.plate].out;
    // Another corner of the same painting: the camera just walks over.
    if (S.a === to.plate) {
      SFX.play("servo", dir > 0 ? 1 : 0); at = k;
      tween(S.fA, { 0: c.f[0], 1: c.f[1] }, 1150, "io"); tween(S, { zA: c.z, dA: DOLLY, panA: c.pan, lit: 0, warp: 0, mix: 0 }, 1150, "io").then(() => id === busy && settle(k));
      await wait(430); if (id !== busy) return;
      await enter(k); if (id !== busy) return;
      show(k); if (to.sound) SFX.play(to.sound, 1);
      if (!quiet) setTimeout(() => id === busy && quip(k), 900);
      return;
    }
    SFX.play("fly", dir);
    const w = $(".word"); w.textContent = to.kanji; w.classList.remove("on"); void w.offsetWidth; w.classList.add("on");
    const pair = S.a + ">" + to.plate, back = DOORS[to.plate + ">" + S.a];
    // Going back the way we came, the camera starts at the door on the far side.
    Object.assign(S, { b: to.plate, mix: 0, fA: DOORS[pair] || (back ? [.5, .5] : PLATES[S.a].door), fB: back ? [...back] : [...c.f], zB: back ? c.z * 2.3 : c.z * 1.5, dB: .75, panB: c.pan, lit: 0 });
    tween(S, { zA: S.zA * 2.5, dA: 1.25 }, 780, "in");
    tween(S, { warp: 1 }, 380, "in").then(() => id === busy && tween(S, { warp: 0 }, 520));
    tween(S, { mix: 1 }, 520, "io", 230);
    tween(S, { zB: c.z, dB: DOLLY }, 1150, "out", 240); tween(S.fB, { 0: c.f[0], 1: c.f[1] }, 1150, "out", 240);
    setTimeout(async () => { if (id !== busy) return; S.shake = .55; at = k; SFX.room(out); await enter(k); if (id === busy) show(k); }, 610);
    setTimeout(() => { if (id === busy) { stopTweens(S); settle(k); } }, 1420);
    if (to.sound) setTimeout(() => id === busy && SFX.play(to.sound, 1), 1000);
    if (!quiet) setTimeout(() => id === busy && quip(k), 1250);
  }
  // One place along. The arrows walk on into the next page; the wheel stays inside this one.
  function step(d, stay) {
    if (pick >= 0) { let i = pick; do i = (i + d + 6) % 6; while (!D.slots[i]); return choose(i); }
    if (at === SKY) return;
    const now = root.dataset.at, k = KEYS[KEYS.indexOf(now) + d];
    if (!k || (stay && PLACE[k].page !== PLACE[now].page)) { SFX.play("denied"); if (S && !calm) S.shake = .25; return; }
    go(k);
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
    unpicked(); show("homelab/squad"); SFX.play("close"); const c = camera(at);
    if (S) { stopTweens(S); S.fA = [...S.fA]; tween(S.fA, { 0: c.f[0], 1: c.f[1] }, 800); tween(S, { zA: 1, dA: DOLLY, lit: 0, panA: 0 }, 800); }
    focus($(`${small() ? ".slist" : ".bays"} [data-unit="${was}"]`));
  }
  const spotlight = (e, v) => { const b = e.target.closest?.("[data-unit]"); if (b && S && pick < 0 && at === "homelab/squad") { S.litx = BAY[b.dataset.unit]; S.litw = .1; tween(S, { lit: v }, 260); } };

  /* ---- launch ---- */
  let filmEnd = null, filmUrl = null;
  async function launch() {
    if (filmEnd || at === SKY || root.hasAttribute("data-film")) return;
    const id = ++busy;
    show(null); hush(); if (S) { stopTweens(S); if (S.b) settle(at); } unpicked();
    const fresh = opts.refresh();
    if (stage) await stage.need("sky").catch(() => {});
    if (id !== busy) return;
    if (!calm) {
      const movie = loadFilm();
      SFX.play("alarm"); $(".siren").classList.add("on"); rail.inert = true;
      if (S) { S.shake = .8; tween(S, { zA: S.zA * 1.16, dA: .3 }, 1500, "in"); }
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
    history.pushState({ k: SKY }, "", "#homelab/launch"); label(SKY); settle(SKY); await enter(SKY);
    if (S && !calm) { Object.assign(S, { flash: 1, zA: 1.7, dA: .9, warp: .9, shake: 1 }); tween(S, { flash: 0 }, 900); tween(S, { warp: 0 }, 1300); tween(S, { zA: 1, dA: .08 }, 2600); }
    await Promise.all([wait(1500), fresh]);
    if (id !== busy || dead) return;
    const verdict = $("[data-verdict]"); verdict.textContent = "Checking";
    $$(".done li").forEach((l) => l.classList.remove("in")); show(SKY); await wait(500);
    const li = $$(".done li");
    for (let i = 0; i < li.length; i++) { if (id !== busy || dead) return; li[i].classList.add("in"); SFX.play(li[i].querySelector(".no") ? "denied" : "ok", i); await wait(330); }
    if (id !== busy || dead) return;
    const bad = D.failed.length;
    verdict.textContent = !li.length ? "No answer." : bad ? `${bad} to look at.` : "All clear.";
    SFX.play(bad || !li.length ? "slam" : "win"); quip(SKY); focus($("[data-home]"));
  }
  // Fetched whole: Safari only plays from a server that can send pieces, and this one can't.
  async function loadFilm() {
    try { if (!filmUrl) { filmUrl = URL.createObjectURL(new Blob([await (await fetch(filmSrc, { signal })).arrayBuffer()], { type: "video/mp4" })); video.src = filmUrl; } return true; } catch { return false; }
  }

  /* ---- find anything ---- */
  const fi = $("input", find), fl = $("ul", find);
  let hits = [], hi = 0;
  const everything = () => [
    ...KEYS.map((k) => ({ t: PLACE[k].name, s: pageOf(PLACE[k].page).label, k: PLACE[k].page, f: () => go(k) })),
    ...D.slots.flatMap((u, i) => (u ? [{ t: u.name, s: u.ok ? "Service" : "Service, down", k: u.desc, f: () => { if (at === "homelab/squad") choose(i); else { go("homelab/squad", { quiet: true }); later(() => at === "homelab/squad" && choose(i), calm ? 120 : 1450); } } }] : [])),
    { t: "Launch", s: "Go through every check", k: "check test cutscene", f: launch }, { t: "Sound on or off", s: "Setting", k: "mute audio", f: () => sound(!SFX.on) }, { t: "Pause or play motion", s: "Setting", k: "animation", f: () => motion(!calm) },
    ...opts.extra(go),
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
  function openFind() { if (root.hasAttribute("data-film")) return; SFX.play("open"); fi.value = ""; filter(); find.showModal(); fi.focus(); }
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
    if (S) { S.warp = S.flash = S.shake = 0; if (S.power > 0) S.power = 9; if (S.b) settle(root.dataset.at); else S.zA = camera(at).z; }
  }

  /* ---- everything you can press ---- */
  const setMenu = (v) => { opts.onmenu(v); SFX.play(v ? "open" : "close"); };
  listen(root, "click", (e) => {
    if (e.target === find) return find.close();
    const row = e.target.closest("#hg-fl li[id]"); if (row) return run(+row.id.slice(4));
    const b = e.target.closest("button"); if (!b) return;
    const d = b.dataset;
    if ("go" in d) { if (d.go === at && pick < 0) return quip(at); SFX.play("press"); if (d.then) opts.onthen(d.go, d.then); go(d.go); }
    else if ("unit" in d) choose(+d.unit);
    else if ("man" in d) SFX.play("ok", tags.findIndex((t) => t.el.contains(b)) % 6);
    else if ("back" in d) unpick();
    else if ("nextunit" in d) step(1);
    else if ("launch" in d) { SFX.play("press"); launch(); }
    else if ("skip" in d) filmEnd?.();
    else if ("home" in d) { SFX.play("press"); go("homelab/hangar"); }
    else if ("find" in d) openFind();
    else if ("snd" in d) sound(!SFX.on);
    else if ("still" in d) { SFX.play("press"); motion(!calm); }
    else if ("menu" in d) setMenu(b.getAttribute("aria-expanded") !== "true");
    else if ("mute" in d) { /* this one makes its own sound */ }
    else SFX.play("press");
  });
  let hovered = null;
  listen(root, "pointerover", (e) => {
    if (e.pointerType === "touch") return;
    const b = e.target.closest("button,a,summary");
    if (b === hovered) return;
    if (hovered) spotlight({ target: hovered }, 0);
    hovered = b;
    if (b) { SFX.play("hover", [...(b.parentElement?.children || [])].indexOf(b) % 6); spotlight({ target: b }, .85); }
  });
  listen(root, "focusin", (e) => spotlight(e, .85));
  listen(root, "input", () => SFX.play("tick", .6));
  listen(root, "change", (e) => e.target.matches("select") && SFX.play("press"));
  listen(root, "focusout", (e) => spotlight(e, 0));
  listen(window, "keydown", (e) => {
    if ($("dialog[open]")) return;
    if (e.key === "Escape") { if (filmEnd) return filmEnd(); if ($(".top nav").classList.contains("open")) return setMenu(false); if (pick >= 0) return unpick(); if (at === SKY) go("homelab/hangar"); return; }
    if (root.hasAttribute("data-film") || e.altKey || e.target.closest?.("input,select,textarea")) return;
    const k = e.key.toLowerCase();
    if (k === "/" || ((e.ctrlKey || e.metaKey) && k === "k")) { e.preventDefault(); return openFind(); }
    if (e.ctrlKey || e.metaKey) return;
    const here = pageOf(root.dataset.page).places;
    if (/^[1-9]$/.test(k)) here[k - 1] && go(`${root.dataset.page}/${here[k - 1].id}`);
    else if (k === "arrowright") step(1);
    else if (k === "arrowleft") step(-1);
    else if (k === "l") launch();
    else if (k === "m") sound(!SFX.on);
  });
  let turn = 0, turned = 0, turnOff;
  listen(root, "wheel", (e) => {
    if (e.ctrlKey || find.open || root.hasAttribute("data-film") || e.target.closest(".scroll,.log,.vlist,dialog,select")) return;
    const n = performance.now(); if (n - turned < 1050) return;
    turn += e.deltaY + e.deltaX; clearTimeout(turnOff); turnOff = setTimeout(() => (turn = 0), 220);
    if (Math.abs(turn) > 70) { const d = Math.sign(turn); turn = 0; turned = n; step(d, true); }
  }, { passive: true });
  let tx = null, ty = 0;
  listen(root, "touchstart", (e) => { tx = e.target.closest(".plot,input,select,textarea,dialog,.film") ? null : e.touches[0].clientX; ty = e.touches[0].clientY; }, { passive: true });
  listen(root, "touchmove", (e) => { if (tx != null) drag = clamp((e.touches[0].clientX - tx) / innerWidth, -1, 1) * -.05; }, { passive: true });
  listen(root, "touchend", (e) => {
    if (tx == null) return;
    const dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty; tx = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.6) step(dx < 0 ? 1 : -1);
  });
  listen(window, "popstate", () => { if (filmEnd) filmEnd(); go(fromHash(location.hash), { push: false }); });
  listen(window, "resize", () => { placeMark(); if (S?.a && !S.b && pick < 0) { stopTweens(S); settle(at); } });

  /* ---- arriving ---- */
  async function arrive() {
    const k = at, id = busy;
    label(k); await enter(k);
    if (!S || calm) { if (S) S.power = 9; settle(k); show(k); quip(k); return; }
    settle(k); const z = S.zA;
    if (PLACE[k].plate === "hangar") {
      S.power = 0; tween(S, { power: 5.2 }, 620, "lin").then(() => (S.power = 9));
      for (let i = 0; i < 5; i++) later(() => { SFX.play("lamp", i); S.shake = .22; }, i * 120);
    } else { S.power = 9; S.flash = .9; tween(S, { flash: 0 }, 900); }
    S.zA = z * 1.35; S.dA = .5; tween(S, { zA: z, dA: DOLLY }, 2000, "out");
    await wait(560); if (dead || id !== busy) return;
    if (PLACE[k].plate === "hangar") burst("hangar", .655, .166);
    show(k); if (PLACE[k].sound) SFX.play(PLACE[k].sound, 1);
    later(() => id === busy && quip(k), 900);
  }
  async function start() {
    motion(calm); store.set("seen", "1");
    if (stage) { S.a = PLACE[at].plate; S.power = 0; await stage.need(S.a).catch(() => {}); } else paint();
    if (dead) return;
    raf = requestAnimationFrame(frame);
    // Sound waits for a first click if the browser wants one.
    const wants = store.get("sound") !== "off", awake = navigator.userActivation?.hasBeenActive;
    if (wants && awake) await sound(true);
    arrive();
    if (wants && !awake) { const once = new AbortController(), f = () => { once.abort(); if (!SFX.on && store.get("sound") !== "off") sound(true); }; for (const t of ["pointerdown", "keydown"]) listen(window, t, f, { signal: AbortSignal.any?.([signal, once.signal]) ?? signal, once: true }); }
    // This page's paintings now, the rest into the browser's cache while nothing else is going on.
    if (stage) for (const k of new Set(pageOf(PLACE[at].page).places.map((p) => p.plate))) { await new Promise((r) => setTimeout(r, 160)); if (dead) return; await stage.need(k).catch(() => {}); }
    later(() => { for (const p of Object.values(PLATES)) { new Image().src = p.src; new Image().src = p.depth; } }, 2500);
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
      if (fresh && !root.hasAttribute("data-film")) { SFX.play("alarm"); if (S && !calm) S.shake = .4; say(fresh.title + "."); }
      known = names;
    },
    tags: readTags, go, burst, sound: SFX.play, still: () => calm,
    mood(m) { Object.assign(mood, m); },
    get at() { return at; },
    debug: { go, choose, launch, SFX, stage, sound },
    destroy() {
      dead = true; busy++; cancelAnimationFrame(raf); stopper.abort(); hush(); tweens.forEach((t) => t.done()); tweens.clear(); filmEnd?.(); video.pause();
      if (filmUrl) URL.revokeObjectURL(filmUrl);
      SFX.set(false); stage?.free(); document.title = title;
    },
  };
}
