<script>
  // Lookups per hour as stacked bars: blocked sits on the baseline in green so hours compare,
  // everything else is the quiet part on top. The same numbers are there as a table.
  import { Table2, ChartColumn } from "@lucide/svelte";
  let { series = [], unit = "hours" } = $props();

  let w = $state(600);
  let table = $state(false);
  let at = $state(null);
  const PADT = 18, GAP = 2;
  const H = $derived(w < 420 ? 176 : 248);

  const step = $derived(unit === "days" ? 86400000 : 3600000);
  // The last bucket is the hour (or day) we're in now.
  const bars = $derived.by(() => {
    const d = new Date();
    if (unit === "days") d.setHours(0, 0, 0, 0); else d.setMinutes(0, 0, 0);
    return series.map((s, i) => ({ ...s, start: new Date(d.getTime() - (series.length - 1 - i) * step) }));
  });
  const name = (d) => (unit === "days" ? d.toLocaleDateString([], { month: "short", day: "numeric" }) : d.toLocaleTimeString([], { hour: "numeric" }));
  const range = (d) => (unit === "days" ? name(d) : `${name(d)} to ${name(new Date(d.getTime() + step))}`);
  const n = (v) => v.toLocaleString();

  function niceCeil(v) {
    const e = 10 ** Math.floor(Math.log10(v));
    for (const m of [1, 2, 2.5, 4, 5, 10]) if (m * e >= v) return m * e;
  }
  const top = $derived(niceCeil(Math.max(4, ...bars.map((b) => b.lookups))));
  const slot = $derived(w / Math.max(1, bars.length));
  const bw = $derived(Math.max(2, Math.min(24, slot - Math.max(2, slot * 0.25))));
  const x = (i) => i * slot + (slot - bw) / 2;
  const px = (v) => (v / top) * (H - PADT);

  // A bar with a rounded top and a flat foot.
  function bar(x, yTop, h, r) {
    if (h <= 0) return "";
    r = Math.min(r, h, bw / 2);
    return `M${x},${yTop + h}V${yTop + r}Q${x},${yTop} ${x + r},${yTop}H${x + bw - r}Q${x + bw},${yTop} ${x + bw},${yTop + r}V${yTop + h}Z`;
  }
  const shapes = $derived(bars.map((b, i) => {
    const hb = b.blocked ? Math.max(2, px(b.blocked)) : 0;
    const rest = b.lookups - b.blocked;
    const gap = hb && rest ? GAP : 0;
    const hr = rest ? Math.max(1, px(b.lookups) - hb - gap) : 0;
    return { blocked: bar(x(i), H - hb, hb, rest ? 0 : 4), rest: bar(x(i), H - hb - gap - hr, hr, 4) };
  }));
  const every = $derived(Math.ceil(bars.length / (w < 420 ? 4 : 6)));

  function move(e) {
    const r = e.currentTarget.getBoundingClientRect();
    at = Math.min(bars.length - 1, Math.max(0, Math.floor((e.clientX - r.left) / slot)));
  }
  function key(e) {
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (e.key === "Escape") at = null;
    if (!d) return;
    e.preventDefault();
    at = at === null ? bars.length - 1 : Math.min(bars.length - 1, Math.max(0, at + d));
  }
  const pick = $derived(at === null ? null : bars[at]);
  const pct = (b) => (b.lookups ? Math.round((b.blocked / b.lookups) * 100) : 0);
</script>

<div class="flex items-center justify-between gap-3">
  <h2 class="text-lg">{unit === "days" ? "Day by day" : "The last 24 hours"}</h2>
  <button type="button" class="chip min-h-11 gap-1.5" onclick={() => (table = !table)}>{#if table}<ChartColumn size={16} aria-hidden="true" />Show chart{:else}<Table2 size={16} aria-hidden="true" />Show table{/if}</button>
</div>

{#if table}
  <div class="mt-3 max-h-60 overflow-y-auto" tabindex="0" role="region" aria-label="Lookups table">
    <table class="tnum w-full text-[14px]">
      <thead class="sticky top-0 bg-surface"><tr><th class="py-2">Time</th><th class="py-2 text-right">Blocked</th><th class="py-2 pr-2 text-right">All lookups</th></tr></thead>
      <tbody>
        {#each bars.toReversed() as b}
          <tr class="border-t border-rule"><td class="py-2">{range(b.start)}</td><td class="py-2 text-right">{n(b.blocked)}</td><td class="py-2 pr-2 text-right">{n(b.lookups)}</td></tr>
        {/each}
      </tbody>
    </table>
  </div>
{:else}
  <div class="mt-1 flex gap-4 text-[12px] text-muted">
    <span class="flex items-center gap-1.5"><i class="size-2.5 rounded-[3px] bg-accent-deep"></i>Blocked</span>
    <span class="flex items-center gap-1.5"><i class="rest-key size-2.5 rounded-[3px]"></i>Let through</span>
  </div>
  <div class="relative mt-2" bind:clientWidth={w}>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
    <svg width={w} height={H} class="block touch-pan-y overflow-visible rounded-[4px]" role="img" tabindex="0"
         aria-label={`Lookups per ${unit === "days" ? "day" : "hour"}, blocked and let through. Use the left and right arrow keys, or Show table.`}
         onpointermove={move} onpointerdown={move} onpointerleave={() => (at = null)} onblur={() => (at = null)} onkeydown={key}>
      {#each [top, top / 2] as t}
        <line x1="0" x2={w} y1={H - px(t)} y2={H - px(t)} class="stroke-rule" />
      {/each}
      {#each shapes as s, i}
        <g class={["transition-opacity duration-[var(--dur-micro)]", at !== null && at !== i && "opacity-45"]}>
          <path d={s.rest} class="rest" /><path d={s.blocked} class="fill-accent-deep" />
        </g>
      {/each}
      <line x1="0" x2={w} y1={H - 0.5} y2={H - 0.5} class="stroke-rule-2" />
    </svg>
    {#each [top, top / 2] as t}
      <span class="tnum pointer-events-none absolute left-0 -translate-y-full text-[12px] text-muted" style:top={`${H - px(t)}px`}>{n(t)}</span>
    {/each}
    {#if pick}
      <div class="pointer-events-none absolute -top-3 z-10 w-40 rounded-input border border-rule bg-surface px-3 py-2 text-[12px] shadow-pop" aria-live="polite"
           style:left={`${x(at) > w / 2 ? Math.max(0, x(at) - 168) : Math.min(w - 160, x(at) + bw + 8)}px`}>
        <div class="text-muted">{range(pick.start)}</div>
        <div class="tnum mt-1 flex items-center gap-1.5 font-medium"><i class="size-2.5 rounded-[3px] bg-accent-deep"></i>{n(pick.blocked)} blocked ({pct(pick)}%)</div>
        <div class="tnum flex items-center gap-1.5 font-medium"><i class="rest-key size-2.5 rounded-[3px]"></i>{n(pick.lookups - pick.blocked)} let through</div>
      </div>
    {/if}
    <div class="relative mt-1.5 h-5 text-[12px] text-muted" aria-hidden="true">
      {#each bars as b, i}
        {#if i === bars.length - 1}<span class="absolute right-0">now</span>
        {:else if i % every === 0 && bars.length - i > every / 2}<span class="tnum absolute whitespace-nowrap" style:left={`${x(i)}px`}>{name(b.start)}</span>{/if}
      {/each}
    </div>
  </div>
{/if}

<style>
  .rest { fill: var(--rest); }
  .rest-key { background: var(--rest); }
  .rest, .rest-key { --rest: #b9ad98; }
  :global(:root[data-mode="dark"]) .rest, :global(:root[data-mode="dark"]) .rest-key { --rest: #56665d; }
</style>
