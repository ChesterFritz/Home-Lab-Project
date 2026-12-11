<script>
  // Internet speed, measured by the Pi on a timer against Cloudflare. The latest result as
  // big figures, the history as a line, and an hour-of-day profile that answers "is it slower
  // in the evening?". The Pi's port is 100 Mbps, so readings top out near 94.
  import { onMount } from "svelte";
  import { Play, RefreshCw } from "@lucide/svelte";
  import { post } from "../lib/api.js";
  import { app, load, toast } from "../lib/store.svelte.js";
  import { ago } from "../lib/format.js";

  let starting = $state(false);
  let range = $state(1); // days
  let w = $state(640);
  let hover = $state(null);

  onMount(() => {
    load("speed");
    // Quick polls while a test runs, slow ones otherwise.
    let t;
    const loop = () => { t = setTimeout(async () => { if (!document.hidden) await load("speed"); loop(); }, app.speed?.running ? 3000 : 60000); };
    loop();
    return () => clearTimeout(t);
  });

  const sp = $derived(app.speed);
  const hist = $derived(sp?.history ?? []);
  const last = $derived(hist.at(-1));
  const now = $derived(sp?.server_time ?? Date.now() / 1000);
  const capped = $derived(sp?.link && sp.link <= 100);

  const week = $derived(hist.filter((r) => r.t >= now - 7 * 86400));
  const avg = (rows, k) => (rows.length ? rows.reduce((s, r) => s + r[k], 0) / rows.length : null);
  const figures = $derived(last ? [
    { k: "Download", v: last.down, u: "Mbps", a: avg(week, "down"), better: "up" },
    { k: "Upload", v: last.up, u: "Mbps", a: avg(week, "up"), better: "up" },
    { k: "Ping", v: last.ping, u: "ms", a: avg(week, "ping"), better: "down" },
    { k: "Jitter", v: last.jitter, u: "ms", a: avg(week, "jitter"), better: "down" },
  ] : []);
  const fmtN = (v) => (v == null ? "–" : v >= 100 ? Math.round(v) : v.toFixed(v >= 10 ? 0 : 1));
  function delta(f) {
    if (f.a == null || week.length < 4) return "";
    const d = f.v - f.a;
    if (Math.abs(d) < Math.max(f.a * 0.08, f.u === "ms" ? 2 : 1)) return "about usual";
    const good = (d > 0) === (f.better === "up");
    return `${good ? "better" : "worse"} than the 7-day ${fmtN(f.a)}`;
  }

  // ── the history line ──
  const H = 170, PT = 14, PB = 22;
  const rows = $derived(hist.filter((r) => r.t >= now - range * 86400));
  const start = $derived(now - range * 86400);
  const top = $derived(Math.max(capped ? 100 : 0, ...rows.flatMap((r) => [r.down, r.up])) * 1.08 || 100);
  const x = (t) => ((t - start) / (range * 86400)) * w;
  const y = (v) => PT + (H - PT - PB) * (1 - v / top);
  // Break the line where a run is missing (more than 2.5 intervals apart).
  function path(k) {
    const gap = (sp?.minutes || 60) * 60 * 2.5;
    return rows.map((r, i) => `${i && r.t - rows[i - 1].t < gap ? "L" : "M"}${x(r.t).toFixed(1)},${y(r[k]).toFixed(1)}`).join(" ");
  }
  const ticks = $derived.by(() => {
    const step = top > 150 ? 50 : 25;
    const out = [];
    for (let v = 0; v <= top; v += step) out.push(v);
    return out;
  });
  const xLabels = $derived.by(() => {
    const n = w < 520 ? 3 : range === 7 ? 7 : 6;
    return Array.from({ length: n }, (_, i) => start + ((i + 0.5) * range * 86400) / n).map((t) => ({
      t, label: new Date(t * 1000).toLocaleString("en-GB", range === 1 ? { hour: "2-digit", minute: "2-digit" } : { day: "numeric", month: "short" }),
    }));
  });
  function onMove(e) {
    const r = e.currentTarget.getBoundingClientRect();
    const t = start + ((e.clientX - r.left) / r.width) * range * 86400;
    let best = null;
    for (const p of rows) if (!best || Math.abs(p.t - t) < Math.abs(best.t - t)) best = p;
    hover = best;
  }

  // ── by hour of day, last 7 days ──
  const hours = $derived.by(() => {
    const b = Array.from({ length: 24 }, (_, h) => ({ h, n: 0, down: 0, ping: 0 }));
    for (const r of week) {
      const h = new Date(r.t * 1000).getHours();
      b[h].n++; b[h].down += r.down; b[h].ping += r.ping;
    }
    return b.map((x) => ({ ...x, down: x.n ? x.down / x.n : null, ping: x.n ? x.ping / x.n : null }));
  });
  const filled = $derived(hours.filter((h) => h.n));
  const hourTop = $derived(Math.max(capped ? 100 : 1, ...filled.map((h) => h.down)));
  const slow = $derived(filled.length >= 6 ? filled.reduce((a, b) => (b.down < a.down ? b : a)) : null);
  const fast = $derived(filled.length >= 6 ? filled.reduce((a, b) => (b.down > a.down ? b : a)) : null);
  const hh = (h) => `${String(h).padStart(2, "0")}:00`;

  async function runNow() {
    starting = true;
    try {
      const r = await post("/api/speed/run");
      toast(r.note);
      await load("speed");
    } catch (e) {
      toast(e.message, "error");
    }
    starting = false;
  }
</script>

<section class="card mt-5 p-5 sm:p-6" aria-labelledby="speed-h">
  <div class="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
    <div>
      <h2 id="speed-h" class="text-xl font-bold">Internet speed</h2>
      <p class="kicker mt-1">
        {sp?.minutes ? `Measured from the Orange Pi every ${sp.minutes % 60 ? `${sp.minutes} min` : sp.minutes === 60 ? 'hour' : `${sp.minutes / 60} hours`}` : "Scheduled tests are off"}{last?.server ? ` · Cloudflare ${last.server}` : ""}{last ? ` · last ${ago(last.t)}` : ""}
      </p>
    </div>
    <button type="button" class="btn" onclick={runNow} disabled={starting || sp?.running}>
      {#if sp?.running}<RefreshCw size={16} class="animate-spin" aria-hidden="true" />Testing, about 20 s{:else}<Play size={16} aria-hidden="true" />Run now{/if}
    </button>
  </div>
  {#if sp?.last_error}
    <p class="mt-3 rounded-input bg-error-wash px-3 py-2 text-sm text-error-deep">Last test failed: {sp.last_error}</p>
  {/if}

  {#if !sp}
    <div class="mt-5 h-48" aria-busy="true"></div>
  {:else if !last}
    <p class="mt-5 max-w-[60ch] text-sm leading-relaxed text-muted">No tests yet. The first one runs within the hour, or press Run now. Each test moves about 130 MB.</p>
  {:else}
    <div class="mt-5 grid gap-x-12 gap-y-8 lg:grid-cols-12">
      <!-- the latest result -->
      <div class="lg:col-span-4">
        <dl class="grid grid-cols-2 overflow-hidden rounded-input bg-sky text-sky-ink [--color-muted:color-mix(in_oklab,var(--color-sky-ink)_72%,transparent)] [--color-rule:color-mix(in_oklab,var(--color-sky-ink)_16%,transparent)]">
          {#each figures as f, i}
            <div class={["min-w-0 px-4 py-4", i % 2 && "border-l border-rule", i >= 2 && "border-t border-rule"]}>
              <dt class="kicker flex items-center gap-2">
                {#if i === 0}<span class="size-2 rounded-full bg-down" aria-hidden="true"></span>{:else if i === 1}<span class="size-2 rounded-full bg-up" aria-hidden="true"></span>{/if}{f.k}
              </dt>
              <dd class="mt-2 flex items-baseline gap-1.5"><span class="fig text-[clamp(2.75rem,5vw,3.75rem)]">{fmtN(f.v)}</span><span class="text-sm text-muted">{f.u}</span></dd>
              <dd class="mt-1 truncate text-xs text-muted">{delta(f)}</dd>
            </div>
          {/each}
        </dl>
        {#if capped}
          <p class="mt-3 text-xs leading-relaxed text-muted">The Pi’s network port is {sp.link} Mbps, so download and upload top out near 94 here even if your plan is faster. Ping and jitter aren’t affected. A dip below that line is real.</p>
        {/if}
      </div>

      <!-- the history -->
      <div class="min-w-0 lg:col-span-8">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <p class="kicker flex items-center gap-4">
            <span class="flex items-center gap-1.5"><span class="h-0.5 w-4 bg-down" aria-hidden="true"></span>Download</span>
            <span class="flex items-center gap-1.5"><span class="h-0.5 w-4 bg-up" aria-hidden="true"></span>Upload</span>
          </p>
          <div class="cells" role="group" aria-label="Time range">
            {#each [[1, "24h"], [7, "7d"], [30, "30d"]] as [d, l]}
              <button type="button" class="cell" aria-pressed={range === d} onclick={() => { range = d; hover = null; }}>{l}</button>
            {/each}
          </div>
        </div>
        <div class="relative mt-3" bind:clientWidth={w}>
          <svg width={w} height={H} class="block overflow-visible" role="img"
               aria-label={`Download and upload over the last ${range === 1 ? "24 hours" : `${range} days`}, ${rows.length} tests`}
               onpointermove={onMove} onpointerleave={() => (hover = null)}>
            {#each ticks as v}
              <line x1="0" x2={w} y1={y(v)} y2={y(v)} class="stroke-rule" stroke-width="1" stroke-dasharray={v ? "2 4" : ""} />
              <text x="0" y={y(v) - 4} class="fill-muted mono text-[10px]">{v}</text>
            {/each}
            {#each xLabels as l}
              <text x={x(l.t)} y={H - 4} text-anchor="middle" class="fill-muted mono text-[10px]">{l.label}</text>
            {/each}
            <path d={path("up")} fill="none" class="stroke-up" stroke-width="1.5" stroke-linejoin="round" />
            <path d={path("down")} fill="none" class="stroke-down" stroke-width="2.25" stroke-linejoin="round" />
            {#if rows.length < 30}
              {#each rows as r}<circle cx={x(r.t)} cy={y(r.down)} r="2.5" class="fill-down" />{/each}
            {/if}
            {#if hover}
              <line x1={x(hover.t)} x2={x(hover.t)} y1={PT} y2={H - PB} class="stroke-muted" stroke-width="1" />
              <circle cx={x(hover.t)} cy={y(hover.down)} r="4" class="fill-down" />
              <circle cx={x(hover.t)} cy={y(hover.up)} r="3.5" class="fill-up" />
            {/if}
          </svg>
          {#if hover}
            <div class="pointer-events-none absolute top-0 z-10 rounded-input border border-rule-2 bg-surface px-3 py-2 text-xs shadow-pop"
                 style:left={`${Math.min(Math.max(x(hover.t) - 80, 0), w - 170)}px`}>
              <p class="kicker">{new Date(hover.t * 1000).toLocaleString("en-GB", { weekday: "short", hour: "2-digit", minute: "2-digit" })}{hover.manual ? " · run by hand" : ""}</p>
              <p class="mono mt-1">↓ {fmtN(hover.down)} · ↑ {fmtN(hover.up)} Mbps · {fmtN(hover.ping)} ms</p>
            </div>
          {/if}
        </div>
        {#if rows.length < 2}<p class="kicker mt-1">The line fills in as tests run.</p>{/if}
      </div>
    </div>

    <!-- by hour of day -->
    <div class="mt-8 border-t border-rule pt-5">
      <div class="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h3 class="font-semibold">Download by hour of day <span class="font-normal text-muted">· last 7 days</span></h3>
        <p class="text-sm text-muted">
          {#if slow && fast && fast.down - slow.down > 3}
            Slowest around <b class="text-ink">{hh(slow.h)}</b> ({fmtN(slow.down)} Mbps), fastest around <b class="text-ink">{hh(fast.h)}</b> ({fmtN(fast.down)})
          {:else if slow}
            About the same at every hour so far
          {:else}
            Needs tests from at least 6 different hours
          {/if}
        </p>
      </div>
      <ol class="mt-4 grid h-28 grid-cols-24 items-end gap-[3px]" aria-label="Average download for each hour of the day">
        {#each hours as b}
          <li class="flex h-full flex-col justify-end" title={b.n ? `${hh(b.h)}: ${fmtN(b.down)} Mbps, ${fmtN(b.ping)} ms, ${b.n} test${b.n === 1 ? "" : "s"}` : `${hh(b.h)}: no tests yet`}>
            <span class="sr-only">{hh(b.h)}: {b.n ? `${fmtN(b.down)} Mbps` : "no tests"}</span>
            <span class={["block rounded-t-[2px]", !b.n ? "h-0.5 bg-rule" : b === slow ? "bg-down" : "bg-rule-2"]}
                  style:height={b.n ? `${Math.max(4, (b.down / hourTop) * 100)}%` : undefined}></span>
          </li>
        {/each}
      </ol>
      <div class="mono mt-1.5 grid grid-cols-4 text-[10px] text-muted" aria-hidden="true">
        <span>00</span><span>06</span><span>12</span><span>18</span>
      </div>
    </div>
  {/if}
</section>
