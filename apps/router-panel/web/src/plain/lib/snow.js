// Snowfall on one canvas: three depths of flakes that sway, drift with the pointer's gusts and
// part around it; plus burst(x, y), a little shower of stars and flakes (the logo uses it).
// Pauses when the tab is hidden; the caller skips it entirely for reduced motion.

let active = null;
export function burst(x, y) { active?.burst(x, y); }

function sprite(r, crystal, color = "#fff") {
  const s = Math.ceil(r * 2 + 4), c = new OffscreenCanvas(s, s), g = c.getContext("2d");
  g.translate(s / 2, s / 2);
  if (crystal) {
    g.strokeStyle = color; g.lineWidth = Math.max(1, r / 5); g.lineCap = "round";
    for (let i = 0; i < 6; i++) {
      g.rotate(Math.PI / 3);
      g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -r);
      g.moveTo(0, -r * 0.55); g.lineTo(r * 0.28, -r * 0.8);
      g.moveTo(0, -r * 0.55); g.lineTo(-r * 0.28, -r * 0.8);
      g.stroke();
    }
  } else {
    const grd = g.createRadialGradient(0, 0, 0, 0, 0, r);
    grd.addColorStop(0, color); grd.addColorStop(0.55, color); grd.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grd; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fill();
  }
  return c;
}

function star(r, color) {
  const s = Math.ceil(r * 2 + 4), c = new OffscreenCanvas(s, s), g = c.getContext("2d");
  g.translate(s / 2, s / 2); g.fillStyle = color; g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 - Math.PI / 2, rr = i % 2 ? r * 0.45 : r;
    g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  g.fill();
  return c;
}

export function startSnow(canvas, { density = 1 } = {}) {
  const ctx = canvas.getContext("2d");
  const dpr = Math.min(2, devicePixelRatio || 1);
  let W = 0, H = 0, flakes = [], sparks = [], raf = 0, last = performance.now();
  let wind = 0, gust = 0, px = -999, py = -999, pvx = 0;
  // White flakes on dark; a frosty blue-grey on the cream light mode, where white would vanish.
  const set = (dot, line) => ({ dots: [1.2, 1.8, 2.6].map((r) => sprite(r, false, dot)), crystals: [5, 7].map((r) => sprite(r, true, line)) });
  const night = set("#ffffff", "rgba(255,255,255,0.9)"), day = set("#9fb6cc", "rgba(128,156,184,0.95)");
  let pal = night;
  const burstSprites = [star(6, "#f3c24b"), star(5, "#ff6b6b"), star(5, "#8ee0ab"), sprite(6, true, "#ffffff"), sprite(3, false, "#ffe9a8")];

  function make(top = false) {
    const depth = Math.random(); // 0 far .. 1 near
    const crystal = depth > 0.88;
    return {
      x: Math.random() * W, y: top ? -10 - Math.random() * 40 : Math.random() * H,
      vy: 18 + depth * 46, sway: 8 + Math.random() * 22, ph: Math.random() * 6.28, fr: 0.4 + Math.random() * 0.9,
      ci: crystal ? (Math.random() * 2 | 0) : -1, di: Math.min(2, depth * 3 | 0),
      a: 0.35 + depth * 0.55, rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.8, depth, ox: 0,
    };
  }
  function size() {
    W = innerWidth; H = innerHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    canvas.style.width = W + "px"; canvas.style.height = H + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.round(Math.min(160, (W * H) / 9500) * density);
    while (flakes.length < n) flakes.push(make());
    flakes.length = n;
  }
  function tick(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    gust *= 0.96; wind += ((Math.sin(now / 7000) * 12 + gust) - wind) * 0.02;
    ctx.clearRect(0, 0, W, H);
    pal = document.documentElement.dataset.mode === "dark" ? night : day;
    for (const f of flakes) {
      const img = f.ci >= 0 ? pal.crystals[f.ci] : pal.dots[f.di];
      f.ph += f.fr * dt;
      f.y += f.vy * dt;
      // Part around the pointer, then drift back.
      const dx = f.x + f.ox - px, dy = f.y - py, d2 = dx * dx + dy * dy;
      if (d2 < 6400) { const d = Math.sqrt(d2) || 1; f.ox += (dx / d) * (80 - d) * 0.06; }
      f.ox *= 0.985;
      f.x += (wind + pvx * 0.02) * (0.4 + f.depth) * dt;
      if (f.y > H + 12) Object.assign(f, make(true));
      if (f.x > W + 20) f.x -= W + 40; else if (f.x < -20) f.x += W + 40;
      const x = f.x + f.ox + Math.sin(f.ph) * f.sway;
      ctx.globalAlpha = f.a;
      if (f.ci >= 0) {
        f.rot += f.vr * dt;
        ctx.save(); ctx.translate(x, f.y); ctx.rotate(f.rot); ctx.drawImage(img, -img.width / 2, -img.height / 2); ctx.restore();
      } else ctx.drawImage(img, x - img.width / 2, f.y - img.height / 2);
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.t += dt; s.vy += 260 * dt; s.vx *= 0.99; s.x += s.vx * dt; s.y += s.vy * dt; s.rot += s.vr * dt;
      const life = 1 - s.t / s.life;
      if (life <= 0) { sparks.splice(i, 1); continue; }
      ctx.globalAlpha = Math.min(1, life * 1.6);
      ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.rot); ctx.scale(s.k, s.k);
      ctx.drawImage(s.img, -s.img.width / 2, -s.img.height / 2); ctx.restore();
    }
    ctx.globalAlpha = 1;
    pvx *= 0.9;
    raf = requestAnimationFrame(tick);
  }
  const onMove = (e) => { pvx = px < -900 ? 0 : (e.clientX - px) * 60; gust += Math.max(-40, Math.min(40, pvx * 0.002)); px = e.clientX; py = e.clientY; };
  const onLeave = () => { px = py = -999; };
  const onVis = () => { cancelAnimationFrame(raf); if (!document.hidden) { last = performance.now(); raf = requestAnimationFrame(tick); } };

  size();
  addEventListener("resize", size);
  addEventListener("pointermove", onMove, { passive: true });
  document.addEventListener("pointerleave", onLeave);
  document.addEventListener("visibilitychange", onVis);
  raf = requestAnimationFrame(tick);

  const api = {
    burst(x, y) {
      for (let i = 0; i < 46; i++) {
        const a = Math.random() * Math.PI * 2, v = 140 + Math.random() * 320;
        sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 180, t: 0, life: 1 + Math.random() * 0.9,
          rot: Math.random() * 6, vr: (Math.random() - 0.5) * 10, k: 0.7 + Math.random() * 0.8, img: burstSprites[i % burstSprites.length] });
      }
    },
    stop() {
      cancelAnimationFrame(raf);
      removeEventListener("resize", size);
      removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerleave", onLeave);
      document.removeEventListener("visibilitychange", onVis);
      if (active === api) active = null;
    },
  };
  active = api;
  return api;
}
