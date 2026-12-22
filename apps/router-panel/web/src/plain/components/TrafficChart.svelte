<script>
  // Download/upload over a fixed time window. Gaps (when nobody had the panel open)
  // break the line instead of being squeezed together, and short spikes are clipped
  // so normal traffic stays readable; hovering shows the exact numbers.
  import { bits } from "../../lib/format.js";
  let { points = [], class: cls = "" } = $props();

  const windows = [[5, "5m"], [15, "15m"]];
  let mins = $state(5);
  let w = $state(600);
  const H = 130, PADL = 0, PADT = 20;
  const span = $derived(mins * 60);

  const end = $derived(points.at(-1)?.t ?? Date.now() / 1000);
  const start = $derived(end - span);
  const pts = $derived(points.filter((p) => p.t >= start));

  // Nice round axis maximum. If one spike is far above the rest, scale to the rest.
  function niceCeil(v) {
    const e = 10 ** Math.floor(Math.log10(v));
    for (const m of [1, 2, 2.5, 5, 10]) if (m * e >= v) return m * e;
  }
  const top = $derived.by(() => {
    const vals = pts.flatMap((p) => [p.down, p.up]).sort((a, b) => a - b);
    if (!vals.length) return 1e6;
    const peak = vals.at(-1);
    const p90 = vals[Math.floor(0.9 * (vals.length - 1))];
    // Never clip what's happening right now (last 30 s); only clip old one-off spikes.
    const recent = Math.max(0, ...pts.slice(-6).flatMap((p) => [p.down, p.up]));
    const base = Math.max(peak > p90 * 3 ? p90 * 1.8 : peak, recent) * 1.05;
    return niceCeil(Math.max(1e6, base));
  });

  const x = (t) => ((t - start) / span) * w;
  const y = (v) => PADT + (H - PADT) * (1 - Math.min(v, top) / top);

  // Split into runs wherever samples are more than 15 s apart.
  const runs = $derived.by(() => {
    const out = [];
    let cur = [];
    for (const p of pts) {
      if (cur.length && p.t - cur.at(-1).t > 15) { out.push(cur); cur = []; }
      cur.push(p);
    }
    if (cur.length) out.push(cur);
    return out;
  });

  // Monotone cubic (Fritsch–Carlson) so the curve never overshoots below zero.
  function curve(xs, ys) {
    const n = xs.length;
    if (n === 1) return `M${xs[0]},${ys[0]}h0.01`;
    const d = [], m = [];
    for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i] || 1));
    m[0] = d[0]; m[n - 1] = d[n - 2];
    for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
    for (let i = 0; i < n - 1; i++) {
      if (d[i] === 0) { m[i] = m[i + 1] = 0; continue; }
      const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
      if (s > 9) { const k = 3 / Math.sqrt(s); m[i] = k * a * d[i]; m[i + 1] = k * b * d[i]; }
    }
    let path = `M${xs[0]},${ys[0]}`;
    for (let i = 0; i < n - 1; i++) {
      const h = (xs[i + 1] - xs[i]) / 3;
      path += ` C${xs[i] + h},${ys[i] + m[i] * h} ${xs[i + 1] - h},${ys[i + 1] - m[i + 1] * h} ${xs[i + 1]},${ys[i + 1]}`;
    }
    return path;
  }
  const lines = $derived(runs.map((r) => {
    const xs = r.map((p) => x(p.t));
    const down = curve(xs, r.map((p) => y(p.down)));
    return { down, area: `${down} L${xs.at(-1)},${H} L${xs[0]},${H} Z`, up: curve(xs, r.map((p) => y(p.up))) };
  }));
  const clipped = $derived(pts.filter((p) => p.down > top));

  const peak = $derived(bits(Math.max(0, ...pts.map((p) => p.down))));
  const ticks = $derived([top, top / 2].map((v) => ({ v, label: bits(v) })));

  // Hover / touch readout.
  let hover = $state(null);
  function move(e) {
    if (!pts.length) return;
    const r = e.currentTarget.getBoundingClientRect();
    const t = start + ((e.clientX - r.left) / r.width) * span;
    let best = pts[0];
    for (const p of pts) if (Math.abs(p.t - t) < Math.abs(best.t - t)) best = p;
    hover = Math.abs(best.t - t) < 20 ? best : null;
  }
  const time = (t) => new Date(t * 1000).toLocaleTimeString([], { hour: "numeric", minute: "2-digit", second: "2-digit" });
  const fmt = (v) => { const b = bits(v); return `${b.value} ${b.unit}`; };
</script>

<section class={["py-4", cls]} aria-label="Internet traffic">
  <div class="mb-2 flex items-center justify-between gap-3">
    <span class="kicker">The last {mins} minutes, download</span>
    <div class="flex items-center gap-3">
      <span class="kicker hidden sm:inline">{pts.length > 1 ? `peak ${peak.value} ${peak.unit}` : ""}</span>
      <div class="cells" role="group" aria-label="Time range">
        {#each windows as [m, label]}
          <button type="button" aria-pressed={mins === m} aria-label={`Last ${m} minutes`} onclick={() => (mins = m)}
                  class="cell min-h-8">{label}</button>
        {/each}
      </div>
    </div>
  </div>

  <div class="relative" bind:clientWidth={w}>
    {#if pts.length < 2}
      <div class="grid place-items-center text-sm text-muted" style:height={`${H}px`}>Collecting traffic, give it a few seconds…</div>
    {:else}
      <svg width={w} height={H} class="wipe-in block touch-none overflow-visible" role="img"
           aria-label={`Download over the last ${mins} minutes, peak ${peak.value} ${peak.unit}`}
           onpointermove={move} onpointerleave={() => (hover = null)} onpointerdown={move}>
        <defs>
          <linearGradient id="tfill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style="stop-color: var(--color-down)" stop-opacity="0.45" />
            <stop offset="1" style="stop-color: var(--color-down)" stop-opacity="0" />
          </linearGradient>
        </defs>

        {#each ticks as tk}
          <line x1={PADL} x2={w} y1={y(tk.v)} y2={y(tk.v)} class="stroke-rule" />
        {/each}
        <line x1={PADL} x2={w} y1={H - 0.5} y2={H - 0.5} class="stroke-rule" />

        {#each lines as l}
          <path d={l.area} fill="url(#tfill)" />
          <path d={l.up} fill="none" class="stroke-up" stroke-opacity="0.45" stroke-width="1" stroke-linejoin="round" stroke-linecap="round" />
          <path d={l.down} fill="none" class="stroke-down" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round" />
        {/each}

        <!-- spikes taller than the scale -->
        {#each clipped as p}
          <path d={`M${x(p.t) - 4},${PADT + 1} L${x(p.t) + 4},${PADT + 1} L${x(p.t)},${PADT - 5} Z`} class="fill-down" />
        {/each}

        {#if hover}
          <line x1={x(hover.t)} x2={x(hover.t)} y1={0} y2={H} class="stroke-muted" stroke-dasharray="2 3" />
          <circle cx={x(hover.t)} cy={y(hover.down)} r="4" class="fill-down stroke-surface" stroke-width="2" />
          <circle cx={x(hover.t)} cy={y(hover.up)} r="3.5" class="fill-up stroke-surface" stroke-width="2" />
        {/if}
      </svg>

      <!-- axis labels sit in HTML so they never stretch -->
      {#each ticks as tk}
        <span class="mono pointer-events-none absolute left-0 -translate-y-full pb-0.5 text-[11px] text-muted" style:top={`${y(tk.v)}px`}>{tk.label.value} {tk.label.unit}</span>
      {/each}

      {#if hover}
        <div class="pointer-events-none absolute top-0 z-10 rounded-input border border-rule bg-surface px-3 py-2 text-xs shadow-pop"
             style:left={`${Math.min(Math.max(x(hover.t) - 70, 0), w - 140)}px`}>
          <div class="text-muted">{time(hover.t)}</div>
          <div class="tnum mt-1 flex items-center gap-1.5 font-medium"><i class="size-2.5 rounded-full bg-down"></i>↓ {fmt(hover.down)}</div>
          <div class="tnum flex items-center gap-1.5 font-medium"><i class="size-2.5 rounded-full bg-up"></i>↑ {fmt(hover.up)}</div>
        </div>
      {/if}
    {/if}
  </div>

  <div class="mono mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted">
    <span>{mins} min ago</span>
    <span class="flex items-center gap-1.5"><i class="h-0.5 w-4 rounded-full bg-down"></i>Download</span>
    <span class="flex items-center gap-1.5"><i class="h-px w-4 bg-up opacity-50"></i>Upload</span>
    {#if clipped.length}<span class="flex items-center gap-1.5"><i class="size-0 border-x-4 border-b-[6px] border-x-transparent border-b-down"></i>Spike above scale, hover for value</span>{/if}
    <span class="ml-auto">now</span>
  </div>
</section>
