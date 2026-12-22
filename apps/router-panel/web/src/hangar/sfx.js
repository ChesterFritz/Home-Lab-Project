// Every sound is built here from oscillators and noise, played into one big metal room.
export const SFX = (() => {
  let ac = null, on = false, bus = null, amb = null; const log = []; const t0 = performance.now();
  function rig(ctx) {
    const out = ctx.createDynamicsCompressor(); out.threshold.value = -14; out.ratio.value = 5; out.attack.value = .003; out.release.value = .22;
    const master = ctx.createGain(); master.gain.value = .8; master.connect(out); const lim = ctx.createWaveShaper(), cv = new Float32Array(1025); for (let i = 0; i < 1025; i++) { const x = i / 512 - 1, a = Math.abs(x); cv[i] = Math.sign(x) * (a < .7 ? a : .7 + .22 * Math.tanh((a - .7) / .22)); } lim.curve = cv; out.connect(lim); lim.connect(ctx.destination);
    const len = ctx.sampleRate * 2.6 | 0, ir = ctx.createBuffer(2, len, ctx.sampleRate); let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 1073741823.5 - 1;
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < len; i++) { const k = i / len; lp += (rnd() - lp) * (.55 - .45 * k); d[i] = lp * Math.pow(1 - k, 2.6); if (i < 5200 && i % 1300 < 2) d[i] += .5; } }
    const rev = ctx.createConvolver(); rev.buffer = ir; const wet = ctx.createGain(); wet.gain.value = .5; rev.connect(wet); wet.connect(master);
    const nb = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = rnd();
    return { ctx, master, rev, nb };
  }
  // one voice: source -> filter -> envelope -> pan -> dry + room
  function voice(r, t, src, { a = .003, d = .2, g = .3, f, q = 1, ft = "lowpass", f2, pan = 0, room = .2, hold = 0 }) {
    const c = r.ctx, e = c.createGain(), p = c.createStereoPanner(); p.pan.value = pan; let n = src;
    if (f) { const b = c.createBiquadFilter(); b.type = ft; b.Q.value = q; b.frequency.setValueAtTime(f, t); if (f2) b.frequency.exponentialRampToValueAtTime(f2, t + a + hold + d); src.connect(b); n = b; }
    n.connect(e); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + a); if (hold) e.gain.setValueAtTime(g, t + a + hold); e.gain.exponentialRampToValueAtTime(.0004, t + a + hold + d); e.connect(p); p.connect(r.master);
    if (room) { const s = c.createGain(); s.gain.value = room; p.connect(s); s.connect(r.rev); } src.start(t); src.stop(t + a + hold + d + .05);
  }
  const osc = (r, t, type, f, f2, dur) => { const o = r.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur); return o; };
  const noise = (r, rate = 1) => { const n = r.ctx.createBufferSource(); n.buffer = r.nb; n.loop = true; n.playbackRate.value = rate; return n; };
  const metal = (r, t, base, g, d, pan = 0, room = .6) => [1, 2.76, 5.4, 8.93, 11.3].forEach((m, i) => voice(r, t, osc(r, t, "sine", base * m), { d: d / (1 + i * .55), g: g / (1 + i * .8), pan, room }));
  // small sounds are lifted so they can be heard over the room
  const LIFT = { hover: 3, tick: 3, talk: 5, radio: 3, servo: 2.2, open: 2, close: 2, press: 1.5, ok: 1.8, denied: 1.8, ping: 1.6, shield: 1.4, weld: 1.6, blast: .9 };
  const lane = (r, n) => { if (!LIFT[n]) return r; r.lanes ??= {}; return r.lanes[n] ??= (() => { const a = r.ctx.createGain(), b = r.ctx.createGain(); a.gain.value = b.gain.value = LIFT[n]; a.connect(r.master); b.connect(r.rev); return { ctx: r.ctx, nb: r.nb, master: a, rev: b }; })(); };
  const N = {
    hover(r, t, p = 0) { voice(r, t, osc(r, t, "triangle", 1650 + p * 260), { d: .035, g: .05, room: .12 }); voice(r, t, noise(r, 1.4), { d: .018, g: .035, f: 5200, ft: "bandpass", q: 2, room: .1 }); },
    press(r, t) { voice(r, t, noise(r), { d: .05, g: .3, f: 2300, ft: "bandpass", q: 1.4, room: .3 }); voice(r, t, osc(r, t, "square", 150, 62, .09), { d: .11, g: .2, f: 900, room: .35 }); voice(r, t + .055, noise(r), { d: .03, g: .15, f: 3600, ft: "bandpass", q: 2 }); },
    // flying into the next place: air, engine, then the heavy stop
    fly(r, t, dir = 0) { voice(r, t, noise(r, .8), { a: .42, d: .46, g: .5, f: 240, f2: 3400, ft: "bandpass", q: .8, pan: -dir * .55, room: .5 }); voice(r, t, osc(r, t, "sawtooth", 46, 118, .55), { a: .3, d: .4, g: .24, f: 260, f2: 900, room: .4 }); voice(r, t + .5, osc(r, t + .5, "sine", 96, 34, .4), { d: .5, g: .6, room: .7, pan: dir * .2 }); voice(r, t + .5, noise(r), { d: .12, g: .22, f: 900, room: .8, pan: dir * .3 }); metal(r, t + .52, 212, .05, .8, dir * .4); },
    lamp(r, t, i = 0) { const p = -0.8 + i * .4; voice(r, t, noise(r), { d: .07, g: .55, f: 700, room: 1, pan: p }); voice(r, t, osc(r, t, "sine", 118, 42, .2), { d: .3, g: .62, room: 1, pan: p }); metal(r, t, 164 + i * 9, .07, 1.1, p, 1); voice(r, t + .06, osc(r, t, "sawtooth", 100), { a: .02, d: .34, g: .04, f: 1500, ft: "bandpass", q: 6, pan: p }); },
    eyes(r, t) { voice(r, t, osc(r, t, "sawtooth", 58, 470, 1.05), { a: .7, d: .7, g: .17, f: 300, f2: 4200, q: 5, room: .7 }); voice(r, t, osc(r, t, "sine", 116, 940, 1.05), { a: .7, d: .9, g: .12, room: .8 }); voice(r, t + 1.02, osc(r, t, "sine", 1880), { d: .9, g: .1, room: 1 }); voice(r, t + 1.02, osc(r, t + 1.02, "sine", 74, 30, .5), { d: .8, g: .6, room: .9 }); },
    servo(r, t, up = 1) { const o = osc(r, t, "sawtooth", up ? 150 : 270, up ? 285 : 140, .3); voice(r, t, o, { a: .03, d: .15, hold: .2, g: .07, f: 1300, ft: "bandpass", q: 3, room: .4 }); voice(r, t, noise(r, .5), { a: .02, d: .12, hold: .2, g: .06, f: 2600, ft: "bandpass", q: 4 }); voice(r, t + .33, noise(r), { d: .05, g: .22, f: 1300, room: .6 }); },
    open(r, t) { N.servo(r, t, 1); voice(r, t + .1, osc(r, t, "sine", 660), { d: .16, g: .08, room: .4 }); voice(r, t + .18, osc(r, t, "sine", 990), { d: .22, g: .08, room: .5 }); },
    close(r, t) { N.servo(r, t, 0); voice(r, t + .08, osc(r, t, "sine", 660), { d: .12, g: .06, room: .3 }); },
    ok(r, t, i = 0) { const f = [523.25, 587.33, 659.25, 783.99, 880, 1046.5][i % 6]; voice(r, t, osc(r, t, "triangle", f), { d: .34, g: .17, room: .55 }); voice(r, t, osc(r, t, "sine", f * 2.01), { d: .22, g: .07, room: .55 }); voice(r, t, noise(r), { d: .03, g: .14, f: 2600, ft: "bandpass" }); },
    win(r, t) { [261.6, 392, 523.3, 659.3, 784].forEach((f, i) => { voice(r, t + i * .07, osc(r, t, "sawtooth", f), { a: .02, d: 1.7, g: .065, f: 700, f2: 2600, room: .8, pan: (i - 2) * .25 }); voice(r, t + i * .07, osc(r, t, "triangle", f * 2), { a: .01, d: 1.3, g: .06, room: .8 }); }); voice(r, t, osc(r, t, "sine", 65, 44, .8), { d: 1.4, g: .5, room: .6 }); },
    tick(r, t, k = .5) { voice(r, t, osc(r, t, "square", 260 + k * 1100), { d: .022, g: .045, f: 2600, room: .1 }); },
    radio(r, t) { voice(r, t, noise(r), { a: .004, d: .05, hold: .05, g: .07, f: 2100, ft: "bandpass", q: 1.6, room: .05 }); voice(r, t + .02, osc(r, t, "square", 1180), { d: .05, g: .028, f: 2400 }); },
    talk(r, t, i = 0) { voice(r, t, osc(r, t, "triangle", 205 + [0, 24, -16, 36, 8, -28][i % 6]), { a: .006, d: .05, g: .075, f: 1200, ft: "bandpass", q: 1.1, room: .06 }); },
    alarm(r, t) { for (let i = 0; i < 3; i++) { const u = t + i * .52; const o = osc(r, u, "sawtooth", 392, 587, .3); voice(r, u, o, { a: .02, hold: .24, d: .2, g: .16, f: 1500, q: 2, room: .9 }); voice(r, u, osc(r, u, "sawtooth", 395, 583, .3), { a: .02, hold: .24, d: .2, g: .1, f: 1300, room: .9, pan: .5 }); } voice(r, t, osc(r, t, "sawtooth", 32, 70, 1.6), { a: 1.2, d: .5, g: .3, f: 200, f2: 700, room: .5 }); },
    blast(r, t) { voice(r, t, noise(r, .55), { a: .012, hold: .5, d: 3.1, g: 1, f: 3600, f2: 110, room: .8 }); voice(r, t, osc(r, t, "sine", 88, 24, 1.3), { a: .004, d: 2.2, g: 1, room: .5 }); voice(r, t + .1, osc(r, t, "sawtooth", 58, 210, 2.4), { a: .6, d: 2, g: .2, f: 400, f2: 1700, room: .7 }); voice(r, t + .2, noise(r, 1.4), { a: 1.2, d: 1.7, g: .26, f: 900, f2: 7200, ft: "bandpass", q: .7, room: .9 }); },
    slam(r, t) { voice(r, t, osc(r, t, "sine", 104, 26, .45), { d: .9, g: .95, room: .9 }); voice(r, t, noise(r), { d: .16, g: .6, f: 1500, f2: 200, room: 1 }); metal(r, t, 138, .1, 1.5, 0, 1); },
    ping(r, t) { voice(r, t, osc(r, t, "sine", 1240, 1180, .5), { d: 1.1, g: .12, room: 1 }); voice(r, t + .34, osc(r, t, "sine", 1240, 1180, .5), { d: .8, g: .04, room: 1, pan: .5 }); },
    // the shield going up (1) or down (0)
    shield(r, t, up = 1) { voice(r, t, osc(r, t, "sawtooth", up ? 70 : 320, up ? 420 : 48, .7), { a: .05, d: .8, g: .17, f: up ? 400 : 2200, f2: up ? 3200 : 160, q: 4, room: .7 }); voice(r, t + (up ? .55 : 0), osc(r, t, "sine", up ? 784 : 196), { d: .9, g: .12, room: 1 }); voice(r, t, noise(r, .7), { a: .2, d: .5, g: .12, f: 1200, ft: "bandpass", q: 1.2, room: .6 }); },
    // heavy bolts sliding home
    lock(r, t) { for (let i = 0; i < 3; i++) { voice(r, t + i * .11, noise(r), { d: .06, g: .32, f: 900 + i * 260, room: .8, pan: (i - 1) * .4 }); metal(r, t + i * .11, 190 - i * 22, .05, .5, (i - 1) * .4, .8); } },
    // wrench and sparks
    weld(r, t) { voice(r, t, noise(r, 1.7), { a: .01, hold: .22, d: .2, g: .12, f: 5200, ft: "bandpass", q: 1.1, room: .4 }); for (let i = 0; i < 4; i++) voice(r, t + .03 + i * .07 * (1 + i * .2), osc(r, t, "square", 2300 + i * 410), { d: .03, g: .04, f: 5200, room: .5, pan: i * .25 - .4 }); metal(r, t + .4, 330, .05, .6, .3, .8); },
    denied(r, t) { voice(r, t, osc(r, t, "square", 186), { hold: .06, d: .06, g: .1, f: 900 }); voice(r, t + .15, osc(r, t, "square", 139), { hold: .1, d: .1, g: .1, f: 800 }); },
  };
  // the room itself: transformer hum, moving air, a far-off clank now and then
  function ambience(r, t = 0, dur = 0) {
    const g = r.ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 2.5); g.connect(r.master); const L = [], hum = r.ctx.createGain(); hum.connect(g);
    [[50, .05], [100.4, .028], [150.7, .012]].forEach(([f, v]) => { const o = osc(r, t, "sawtooth", f), b = r.ctx.createBiquadFilter(), k = r.ctx.createGain(); b.type = "lowpass"; b.frequency.value = 230; k.gain.value = v; o.connect(b); b.connect(k); k.connect(hum); o.start(t); L.push(o); });
    const n = noise(r, .5), b = r.ctx.createBiquadFilter(), k = r.ctx.createGain(), lfo = r.ctx.createOscillator(), lg = r.ctx.createGain(); b.type = "bandpass"; b.frequency.value = 330; b.Q.value = .5; k.gain.value = .045; lfo.frequency.value = .07; lg.gain.value = 170; lfo.connect(lg); lg.connect(b.frequency); n.connect(b); b.connect(k); k.connect(g); n.start(t); lfo.start(t); L.push(n, lfo);
    if (dur) L.forEach(x => x.stop(t + dur)); return { g, out: (v) => { const now = r.ctx.currentTime; hum.gain.setTargetAtTime(v ? .12 : 1, now, .5); b.frequency.setTargetAtTime(v ? 620 : 330, now, .6); k.gain.setTargetAtTime(v ? .075 : .045, now, .6); }, stop: () => { g.gain.setTargetAtTime(0, r.ctx.currentTime, .3); setTimeout(() => L.forEach(x => x.stop()), 1600); } };
  }
  // outside: crickets now and then instead of far-off metal
  let outside = false; const crickets = () => { const t = ac.currentTime, p = Math.random() * 1.6 - .8; for (let i = 0; i < 9; i++) voice(bus, t + i * .062, osc(bus, t, "sine", 4300 + Math.random() * 60), { a: .008, d: .03, g: .012, pan: p, room: .15 }); };
  let clank; const clanks = () => { clearTimeout(clank); clank = setTimeout(() => { if (on && !document.hidden) if (outside) crickets(); else metal(bus, ac.currentTime, 90 + Math.random() * 160, .018, 1.8, Math.random() * 1.6 - .8, 1.3); clanks(); }, (outside ? 2500 : 7000) + Math.random() * (outside ? 4000 : 12000)); };
  return {
    get on() { return on; }, names: Object.keys(N), log, t0,
    async set(v) { if (v) { if (!ac) { ac = new (window.AudioContext || webkitAudioContext)({ latencyHint: "interactive" }); bus = rig(ac); } await ac.resume(); if (!on) { on = true; amb = ambience(bus, ac.currentTime); amb.out(outside); clanks(); } } else if (on) { on = false; amb?.stop(); clearTimeout(clank); } },
    room(v) { outside = v; if (on) amb?.out(v); },
    play(name, x) { if (log.length > 500) log.length = 0; log.push([(performance.now() - t0) / 1000, name, x]); if (on && !document.hidden) try { N[name](lane(bus, name), ac.currentTime + .004, x); } catch (e) { console.warn(name, e); } },
    // the same sounds rendered to a file, for checking levels and for the demo recording
    async render(events, dur, hum = true) { const c = new OfflineAudioContext(2, Math.ceil(dur * 44100), 44100), r = rig(c); if (hum) ambience(r, 0, dur); for (const [t, n, x] of events) if (N[n] && t < dur) N[n](lane(r, n), Math.max(0, t), x); return c.startRendering(); },
  };
})();
