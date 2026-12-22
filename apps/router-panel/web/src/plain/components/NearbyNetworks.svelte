<script>
  // Neighbours' Wi‑Fi, as the router hears it: how crowded each channel is, whether a quieter
  // one exists, and the list. The scan is the router's own "query neighbours" read; switching
  // channel goes through the same confirm-and-apply as the band cards above.
  import { onMount } from "svelte";
  import { RefreshCw } from "@lucide/svelte";
  import { app, load } from "../../lib/store.svelte.js";
  import { band, bandName, ago } from "../../lib/format.js";

  let { onswitch, busy = false } = $props();
  let scanning = $state(false);
  let showAll = $state({ "5g": false, "2g": false });

  onMount(() => { load("neighbours"); });

  const nb = $derived(app.neighbours);
  const order = ["5g", "2g"];
  const CH = {
    "2g": [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13],
    "5g": [36, 40, 44, 48, 52, 56, 60, 64, 100, 104, 108, 112, 116, 120, 124, 128, 132, 136, 140],
  };
  const weight = (r) => Math.max(0, (r ?? -100) + 95);
  const nets = (b) => (nb?.networks ?? []).filter((n) => n.band === b);
  const load_ = (b, ch) => nets(b).filter((n) => n.channel === ch).reduce((s, n) => s + weight(n.rssi), 0);
  const peak = (b) => Math.max(30, ...CH[b].map((c) => load_(b, c)));
  const bars = (rssi) => (rssi >= -60 ? 4 : rssi >= -70 ? 3 : rssi >= -80 ? 2 : 1);

  async function rescan() {
    scanning = true;
    await load("neighbours", true);
    scanning = false;
  }
</script>

<section class="panel mt-8" aria-labelledby="nb-h">
  <div class="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 pt-4">
    <div>
      <h2 id="nb-h" class="text-xl font-semibold tracking-tight">Nearby networks</h2>
      <p class="kicker mt-1">Heard by the router{nb?.time ? ` · scanned ${ago(nb.time)}` : ""} · stronger ones count more</p>
    </div>
    <button type="button" class="btn" onclick={rescan} disabled={scanning}>
      <RefreshCw size={16} class={scanning ? "animate-spin" : ""} aria-hidden="true" />{scanning ? "Scanning…" : "Scan again"}
    </button>
  </div>

  {#if !nb}
    <div class="mt-5 h-64" aria-busy="true"></div>
  {:else}
    <div class="mt-5 grid gap-x-12 gap-y-10 lg:grid-cols-2">
      {#each order as b}
        {@const a = nb.advice?.[b]}
        {@const list = nets(b)}
        {@const pk = peak(b)}
        {#if a}
          <div class="min-w-0">
            <p class="flex items-center gap-2.5 font-medium"><span class={["size-2.5 rounded-full", band[b].bg]} aria-hidden="true"></span>{bandName[b]}<span class="kicker">channel {a.channel}{b === "5g" ? `, ${a.width_mhz} MHz wide` : ""}</span></p>
            <p class="mt-2 text-[15px] leading-relaxed">
              {#if !a.overlapping}
                Nobody else is on your channel.
              {:else}
                {a.overlapping} network{a.overlapping === 1 ? "" : "s"} {b === "2g" ? "overlap" : "share"}{a.overlapping === 1 ? "s" : ""} your channel{a.strongest != null ? `, the strongest at ${a.strongest} dBm` : ""}{a.strongest != null && a.strongest < -85 ? ", too faint to matter" : ""}.
              {/if}
              {#if a.suggest}
                Channel <b>{a.suggest}</b> is quieter.
              {:else}
                {a.overlapping ? "No other channel is clearly better." : ""}
              {/if}
            </p>
            {#if a.suggest}
              <div class="mt-3 flex flex-wrap items-center gap-3">
                <button type="button" class="btn" disabled={busy} onclick={() => onswitch?.(b, a.suggest)}>Switch to channel {a.suggest}</button>
                {#if a.suggest_dfs}<span class="text-xs text-muted">Shared with weather radar: the router may move off it if radar is detected.</span>{/if}
              </div>
            {/if}

            <!-- crowding per channel -->
            <ol class="mt-5 flex h-24 items-end gap-[3px]" aria-label={`How crowded each ${bandName[b]} channel is`}>
              {#each CH[b] as c}
                {@const v = load_(b, c)}
                <li class="flex h-full min-w-0 flex-1 flex-col justify-end" title={`Channel ${c}: ${list.filter((n) => n.channel === c).length} network(s)`}>
                  <span class="sr-only">Channel {c}{c === a.channel ? " (yours)" : ""}: {list.filter((n) => n.channel === c).length} networks</span>
                  {#if c === a.channel}
                    <span class={["mb-1 block h-1.5 rounded-full", band[b].bg]} aria-hidden="true"></span>
                  {/if}
                  <span class={["block rounded-t-[2px]", v ? (c === a.channel ? "bg-ink" : "bg-ink-2/60") : "bg-rule"]}
                        style:height={v ? `${Math.max(6, (v / pk) * 80)}%` : "2px"}></span>
                </li>
              {/each}
            </ol>
            <div class="mono mt-1.5 flex gap-[3px] text-[10px] text-muted" aria-hidden="true">
              {#each CH[b] as c, i}<span class="min-w-0 flex-1 text-center">{b === "2g" || i % 2 === 0 ? c : ""}</span>{/each}
            </div>
            {#if b === "5g"}<p class="kicker mt-1">52 and up are shared with weather radar</p>{/if}

            <!-- the networks -->
            <ul class="mt-5 border-t border-rule">
              {#each showAll[b] ? list : list.slice(0, 6) as n (n.bssid)}
                <li class="grid min-h-11 grid-cols-[minmax(0,1fr)_3rem_auto] items-center gap-x-3 border-b border-rule py-1.5 text-sm">
                  <span class="min-w-0">
                    <span class={["block truncate", n.ssid ? "font-medium" : "italic text-muted"]}>{n.ssid || "Hidden name"}</span>
                    <span class="block truncate text-xs text-muted">{n.security}</span>
                  </span>
                  <span class={["mono text-right", n.channel === a.channel && "font-medium text-ink"]}>ch {n.channel}</span>
                  <span class="flex items-center justify-end gap-2" title={`${n.rssi} dBm`}>
                    <span class="mono w-14 text-right text-xs text-muted">{n.rssi} dBm</span>
                    <span class="flex h-3.5 items-end gap-[2px]" aria-hidden="true">
                      {#each [1, 2, 3, 4] as k}<span class={["w-1 rounded-[1px]", k <= bars(n.rssi) ? "bg-ink" : "bg-rule-2"]} style:height={`${k * 25}%`}></span>{/each}
                    </span>
                  </span>
                </li>
              {:else}
                <li class="py-3 text-sm text-muted">No other networks heard on {bandName[b]}.</li>
              {/each}
            </ul>
            {#if list.length > 6}
              <button type="button" class="btn mt-3" onclick={() => (showAll[b] = !showAll[b])}>{showAll[b] ? "Show fewer" : `Show all ${list.length}`}</button>
            {/if}
          </div>
        {/if}
      {/each}
    </div>
  {/if}
</section>
