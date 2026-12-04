<script>
  // The network hero: a graphite panel with the live line map beside a duotone photograph.
  // The map runs from the internet down the fiber to the router and out along each band;
  // download and upload travel it as pulses (more traffic, more and faster pulses). Below,
  // who is using it. The router counts traffic per band and port, not per device.
  import { bits, band, bandName, deviceName } from "../lib/format.js";
  let { down = null, up = null, online = true, bands = null, devices = [] } = $props();

  const order = ["5g", "2g", "lan"];
  const on = $derived(devices.filter((d) => d.online));
  const byBand = $derived(Object.fromEntries(order.map((b) => [b, on.filter((d) => d.connection === b)])));
  const reduce = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

  let boxW = $state(800);
  const c = $derived(boxW < 560);
  const L = $derived(c
    ? { W: 430, H: 220, ix: 32, rx: 182, rs: 0.68, B: 296, fs: 16, fsS: 14 }
    : { W: 760, H: 220, ix: 30, rx: 330, rs: 1, B: 556, fs: 15, fsS: 13 });
  const cy = $derived(L.H / 2);
  const half = $derived(75 * L.rs);
  const by = $derived({ "5g": cy - 76, "2g": cy, lan: cy + 76 });
  const fiberD = $derived(`M${L.ix + 16},${cy} L${L.rx - half - 4},${cy}`);
  // Transit-map branches: straight runs with 45° turns.
  const branchD = (b) => {
    const x0 = L.rx + half + 2, x1 = L.B - 8, dy = by[b] - cy, turn = x0 + 24;
    return dy === 0 ? `M${x0},${cy} L${x1},${cy}` : `M${x0},${cy} L${turn},${cy} L${turn + Math.abs(dy)},${by[b]} L${x1},${by[b]}`;
  };

  function pulses(bps, len = 1) {
    if (!online || reduce || bps == null || bps < 5e3) return { n: 0, dur: 0 };
    const n = Math.min(4, 1 + Math.max(0, Math.floor(Math.log10(bps / 1e4))));
    const dur = Math.max(0.5, 3.6 - Math.log10(1 + bps / 1e5) * 1.15) * len;
    return { n, dur: Math.round(dur * 4) / 4 };
  }
  function blink(bps) {
    if (bps == null || bps < 2e4) return 0;
    return Math.max(0.15, 1.1 - Math.log10(1 + bps / 1e5) * 0.35).toFixed(2);
  }

  const fmt = (v) => { if (v == null) return "–"; const b = bits(v); return `${b.value} ${b.unit}`; };
  const short = (v) => { if (v == null) return "–"; const b = bits(v); return b.value + (b.unit[0] === "b" ? "" : b.unit[0].toUpperCase().replace("K", "k")); };

  const sum = (b) => (bands?.[b]?.down ?? 0) + (bands?.[b]?.up ?? 0);
  const total = $derived(bands ? order.reduce((s, b) => s + sum(b), 0) : 0);
  const ranked = $derived(bands ? [...order].sort((a, b) => sum(b) - sum(a)) : order);
  const share = (b) => (total ? Math.round((sum(b) / total) * 100) : 0);
  const top = $derived(bands && total > 2e4 ? ranked[0] : null);

  const leds = $derived([
    { id: "PWR", on: true, blink: 0 },
    { id: "PON", on: online, blink: 0 },
    { id: "LOS", on: !online, bad: true, blink: 0 },
    { id: "LAN", on: byBand.lan.length > 0, blink: blink(bands?.lan && sum("lan")) },
    { id: "2.4G", on: true, blink: blink(bands?.["2g"] && sum("2g")) },
    { id: "5G", on: true, blink: blink(bands?.["5g"] && sum("5g")) },
  ]);
</script>

{#snippet flow(id, bpsDown, bpsUp, len)}
  {@const pd = pulses(bpsDown, len)}
  {@const pu = pulses(bpsUp, len)}
  {#key `${pd.n}-${pd.dur}`}
    {#each Array(pd.n) as _, i}
      <circle r="4.5" class="fill-down-board">
        <animateMotion dur={`${pd.dur}s`} begin={`${(i * pd.dur) / pd.n}s`} repeatCount="indefinite"><mpath href={`#${id}`} /></animateMotion>
      </circle>
    {/each}
  {/key}
  {#key `${pu.n}-${pu.dur}`}
    {#each Array(pu.n) as _, i}
      <circle r="3.5" class="fill-up-board">
        <animateMotion dur={`${pu.dur}s`} begin={`${(i * pu.dur) / pu.n + pu.dur / (2 * pu.n)}s`} repeatCount="indefinite"
                       keyPoints="1;0" keyTimes="0;1" calcMode="linear"><mpath href={`#${id}`} /></animateMotion>
      </circle>
    {/each}
  {/key}
{/snippet}

<section class="panel overflow-hidden" aria-label="Network">
  <div class="grid bg-graphite text-graphite-ink lg:grid-cols-[minmax(0,1fr)_minmax(0,30%)]">
    <div class="min-w-0" bind:clientWidth={boxW}>
      <!-- figures -->
      <div class="flex flex-wrap items-end gap-x-10 gap-y-4 px-5 pt-5 sm:px-7 sm:pt-7">
        <div class="w-full">
          <p class="flex items-center gap-2 text-sm text-graphite-muted">
            <span class={["size-2 rounded-full", online ? "bg-success" : "bg-error"]} aria-hidden="true"></span>
            {online ? "Internet is up, live from the router’s fiber port" : "Internet is down"}
          </p>
        </div>
        <div>
          <div class="flex items-center gap-2 font-display text-sm font-medium text-graphite-muted"><span class="size-2.5 rounded-full bg-down-board"></span>Download</div>
          <div class="fig mt-1.5 text-5xl sm:text-6xl">{down == null ? "–" : bits(down).value}<span class="ml-2 font-body text-lg font-normal tracking-normal text-graphite-muted">{down == null ? "" : bits(down).unit}</span></div>
        </div>
        <div>
          <div class="flex items-center gap-2 font-display text-sm font-medium text-graphite-muted"><span class="size-2.5 rounded-full bg-up-board"></span>Upload</div>
          <div class="fig mt-1.5 text-5xl sm:text-6xl">{up == null ? "–" : bits(up).value}<span class="ml-2 font-body text-lg font-normal tracking-normal text-graphite-muted">{up == null ? "" : bits(up).unit}</span></div>
        </div>
      </div>

      <!-- line map -->
      <div class="px-3 pb-4 pt-2 sm:px-6">
        <svg viewBox={`0 0 ${L.W} ${L.H}`} class="w-full" role="img"
             aria-label={`Internet reaches the router by fiber, ${fmt(down)} down and ${fmt(up)} up. ${order.map((b) => `${bandName[b]}: ${byBand[b].length} devices`).join(", ")}.`}>
          <!-- fiber -->
          <path d={fiberD} fill="none" class="stroke-graphite-2" stroke-width="10" stroke-linecap="round" />
          <path id="fiber-path" d={fiberD} fill="none" class="stroke-graphite-muted" stroke-opacity={online ? 0.45 : 0.15} stroke-width="1.5" />
          {@render flow("fiber-path", down, up, 1)}
          <text x={(L.ix + 16 + L.rx - half) / 2} y={cy - 16} text-anchor="middle" class="fill-graphite-muted" font-size={L.fsS}>Fiber</text>

          <!-- lines -->
          {#each order as b}
            {@const n = byBand[b].length}
            {@const r = bands?.[b]}
            <path id={`br-${b}`} d={branchD(b)} fill="none" class={band[b].stroke} stroke-opacity={n ? 1 : 0.35}
                  stroke-width="4" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray={n ? "0" : "2 8"} />
            {@render flow(`br-${b}`, r?.down, r?.up, 0.7)}
            <circle cx={L.B} cy={by[b]} r="8" class={["stroke-graphite", band[b].fill]} stroke-width="3" />
            <text x={L.B + 16} y={by[b] - 5} class="fill-graphite-ink font-display" font-size={L.fs} font-weight="600">{bandName[b]}<tspan dx="8" class="fill-graphite-muted font-body" font-weight="400" font-size={L.fsS}>{n} {c ? "" : n === 1 ? "device" : "devices"}</tspan></text>
            <text x={L.B + 16} y={by[b] + 14} font-size={L.fsS} class="fill-graphite-muted">
              {#if r}↓ {c ? short(r.down) : fmt(r.down)}<tspan dx="10">↑ {c ? short(r.up) : fmt(r.up)}</tspan>{:else}measuring{/if}
            </text>
          {/each}

          <!-- internet -->
          <circle cx={L.ix} cy={cy} r="17" class="fill-graphite-2 stroke-graphite-muted" stroke-width="1.5" />
          <g transform={`translate(${L.ix - 10} ${cy - 10}) scale(0.84)`} class="stroke-graphite-ink" stroke-width="1.75" fill="none">
            <circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.5 2.5 3.5 5.5 3.5 9s-1 6.5-3.5 9c-2.5-2.5-3.5-5.5-3.5-9s1-6.5 3.5-9z" />
          </g>
          <text x={L.ix} y={cy + 38} text-anchor="middle" class="fill-graphite-muted" font-size={L.fsS}>Internet</text>

          <!-- the router: the Huawei unit drawn flat, LEDs live -->
          <g transform={`translate(${L.rx} ${cy}) scale(${L.rs})`}>
            <rect x="-60" y="33" width="14" height="6" rx="2" class="fill-graphite-muted" />
            <rect x="46" y="33" width="14" height="6" rx="2" class="fill-graphite-muted" />
            <path d="M-62,-42 L62,-42 Q66,-42 69,-38 L75,-28 L-75,-28 L-69,-38 Q-66,-42 -62,-42 Z" class="fill-graphite-ink" />
            {#each Array(9) as _, i}
              <line x1={-40 + i * 10} y1="-39" x2={-43 + i * 10.8} y2="-31" class="stroke-graphite-muted" stroke-width="1.5" stroke-linecap="round" />
            {/each}
            <rect x="-75" y="-28" width="150" height="62" rx="6" class="fill-graphite-ink" />
            <rect x="-75" y="-28" width="150" height="8" class="fill-graphite-ink" />
            <line x1="-75" y1="-28" x2="75" y2="-28" class="stroke-graphite-muted" stroke-width="1" />
            {#if !c}<text x="-64" y="-12" font-size="8" font-weight="600" class="fill-graphite font-display">EG8041X6</text>{/if}
            <rect x="-64" y="-4" width="128" height="18" rx="9" class="fill-graphite" />
            {#each leds as led, i}
              <circle cx={-52 + i * 20.8} cy="5" r="3"
                      class={led.on ? (led.bad ? "fill-error" : "fill-down-board") : "fill-graphite-2"}
                      style:animation={led.on && +led.blink ? `blink ${led.blink}s ease-in-out infinite` : undefined} />
              {#if !c}<text x={-52 + i * 20.8} y="27" text-anchor="middle" font-size="6.5" font-weight="500" class="fill-graphite">{led.id}</text>{/if}
            {/each}
          </g>
          <text x={L.rx} y={cy + 58} text-anchor="middle" class="fill-graphite-muted" font-size={L.fsS}>Router</text>
        </svg>
      </div>
    </div>

    <!-- the photograph: a real rack, in the graphite duotone. Replace web/public/hero.jpg with your own. -->
    <figure class="relative m-0 order-first h-40 sm:h-52 lg:order-none lg:h-auto lg:min-h-full photo-fade" data-slot>
      <img src="hero.jpg" alt="Server racks with rows of status lights" width="1920" height="1280" style="object-position: 40% 50%" />
    </figure>
  </div>

  <!-- who's using it -->
  <div>
    <div class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-5 pb-3 pt-5 sm:px-7">
      <h2 class="text-xl">Who’s using it</h2>
      <p class="text-xs text-muted">Counted per Wi‑Fi band and cable port. The router doesn’t count per device.</p>
    </div>
    {#if !bands}
      <p class="px-5 pb-6 text-sm text-muted sm:px-7">Measuring traffic per band, about 30 seconds…</p>
    {:else}
      <table class="w-full text-sm">
        <thead>
          <tr class="border-y border-rule bg-paper-2">
            <th class="px-5 py-2.5 sm:px-7">Line</th>
            <th class="hidden px-2 py-2.5 md:table-cell">On it</th>
            <th class="px-2 py-2.5 text-right">Down</th>
            <th class="px-2 py-2.5 text-right">Up</th>
            <th class="px-5 py-2.5 text-right sm:px-7">Share</th>
          </tr>
        </thead>
        <tbody>
          {#each ranked as b}
            {@const r = bands[b]}
            {@const devs = byBand[b]}
            {@const busiest = b === top}
            <tr class={["border-b border-rule align-top last:border-b-0", busiest && "bg-accent-wash"]}>
              <td class="px-5 py-3.5 sm:px-7">
                <span class="flex items-center gap-2.5 font-display font-semibold"><span class={["size-2.5 shrink-0 rounded-full", band[b].bg]}></span>{bandName[b]}{#if busiest}<span class="text-xs font-medium text-accent-deep">Busiest</span>{/if}</span>
                <span class="mt-1 block pl-5 text-xs text-muted md:hidden">{devs.length === 1 ? `All from ${deviceName(devs[0])}` : `${devs.length} devices`}</span>
              </td>
              <td class="hidden px-2 py-3.5 text-ink-2 md:table-cell">
                {#if devs.length === 1}All from <strong class="font-medium text-ink">{deviceName(devs[0])}</strong>{:else if devs.length}{devs.map(deviceName).join(", ")}{:else}<span class="text-muted">Nobody</span>{/if}
              </td>
              <td class="px-2 py-3.5 text-right font-medium">{fmt(r?.down)}</td>
              <td class="px-2 py-3.5 text-right font-medium">{fmt(r?.up)}</td>
              <td class="px-5 py-3.5 sm:px-7">
                <div class="flex items-center justify-end gap-3">
                  <span class="hidden h-1.5 w-20 overflow-hidden rounded-full bg-paper-3 sm:block"><span class="block h-full rounded-full bg-accent" style:width={`${share(b)}%`}></span></span>
                  <span class="w-10 text-right font-display font-semibold">{share(b)}%</span>
                </div>
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}
    <p class="border-t border-rule px-5 py-3 text-[11px] text-muted sm:px-7">Photograph: <a href="https://commons.wikimedia.org/wiki/File:NOIRLab_HQ_Server_Racks_(6V6A0395-CC).jpg" target="_blank" rel="noopener" class="underline">NOIRLab/NSF/AURA/T. Slovinský</a>, CC BY 4.0, Wikimedia Commons</p>
  </div>
</section>
