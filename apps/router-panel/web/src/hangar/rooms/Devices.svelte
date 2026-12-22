<script>
  // Everything connected, on the command table: the router in the middle, everyone around it.
  import { onMount } from "svelte";
  import { app, load, poll } from "../../lib/store.svelte.js";
  import { deviceName, maker, routerDuration, signal } from "../../lib/format.js";
  import { plural, word } from "../data.js";
  import { BAND, HUE, bars, dbm } from "../say.js";

  let { rail, then, place } = $props();
  let only = $state("all"), who = $state(null), busy = $state(false);
  onMount(() => poll("devices", 10000, true));
  async function refresh() { busy = true; await load("devices", true); busy = false; }

  const all = $derived(app.devices?.devices ?? []), online = $derived(all.filter((d) => d.online)), away = $derived(all.filter((d) => !d.online));
  const of = (b) => online.filter((d) => d.connection === b);
  const shown = $derived(only === "all" ? online : of(only)), sel = $derived(shown.find((d) => d.mac === who));
  $effect(() => { const t = then["devices/map"]; if (t && place === "devices/map") { only = "all"; who = t; delete then["devices/map"]; } });
  const how = (d) => BAND[d.connection] ?? d.port, link = (d) => (d.radio ? `${Math.max(d.radio.rx_mbps, d.radio.tx_mbps)} Mbps` : "");
  const strength = (d) => (d.radio ? `${signal(d.radio.rssi).word}, ${dbm(d.radio.rssi)}` : d.connection === "lan" ? "Wired" : "Joining");
  const facts = (d) => [["Connected by", how(d)], ["Signal", strength(d)], ["Link speed", link(d)], ["Address", d.ip], ["MAC", d.mac], ["Online for", routerDuration(d.online_for)]].filter((f) => f[1]);
  // Cable devices sit on the inner ring; on Wi-Fi, the weaker the signal, the further out.
  const spot = (d, i) => { const a = i * 2.399 + .5, r = d.radio ? .44 + .52 * Math.min(1, Math.max(0, (-d.radio.rssi - 38) / 47)) : .27; return [.585 + Math.cos(a) * r * .325, .7355 + Math.sin(a) * r * .165]; };
  const error = $derived(!app.devices && app.error);
  $effect(() => {
    rail["devices/map"] = { text: app.devices ? `${online.length} connected` : error ? "No answer" : "Looking", wait: !app.devices };
    rail["devices/list"] = { text: app.devices ? `${of("5g").length + of("2g").length} on Wi-Fi, ${of("lan").length} on cable` : "", wait: !app.devices };
    rail["devices/away"] = { text: app.devices ? `${away.length} seen before` : "", wait: !app.devices };
  });
</script>

{#snippet meter(d)}<span class="sig" role="img" aria-label={strength(d)}>{#each [1, 2, 3, 4] as b}<i class={b <= bars(d.radio?.rssi) ? "lit" : ""} style:height={`${b * 25}%`}></i>{/each}</span>{/snippet}

<svg class="rings" data-on="devices/map" width="1" height="1" style="overflow:visible" aria-hidden="true"><defs><linearGradient id="dg" x1="0" x2="1"><stop offset="0" stop-color="#ffb23e" stop-opacity="0" /><stop offset="1" stop-color="#ffb23e" stop-opacity=".42" /></linearGradient></defs><ellipse rx="26" ry="26" /><ellipse rx="58" ry="58" /><ellipse rx="90" ry="90" /><path class="sweep" d="M0,0L88,0A88,88 0 0 0 62,-62Z" fill="url(#dg)" /></svg>
<div class="tag men" data-on="devices/map" data-plate="table" data-u=".585" data-v=".7355"><span class="hub">Router</span></div>
{#each online as d, i (d.mac)}
  {@const [u, v] = spot(d, i)}
  <div class="tag men" data-on="devices/map" data-plate="table" data-u={u} data-v={v}><button type="button" class={["man", only !== "all" && d.connection !== only && "faded"]} style:--c={HUE[d.connection] ?? "#b9bfb6"} style:--n={i % 9} data-man={d.mac} aria-pressed={who === d.mac} aria-label={`${deviceName(d)}, ${how(d)}`} onclick={() => { if (d.connection !== only) only = "all"; who = d.mac; }} onpointerenter={() => { if (only === "all" || d.connection === only) who = d.mac; }} onfocus={() => (who = d.mac)}><i></i><em>{deviceName(d)}</em></button></div>
{/each}
<section class="pane" data-on="devices/map">
  <h2>{!app.devices ? (error ? "Can't read the devices" : "Looking around") : online.length ? `${word(online.length)} here now` : "Nobody is connected"}</h2>
  {#if error}<p class="hlead">{error}</p>{/if}
  <div class="seg filt">{#each [["all", "All", online.length], ["5g", "5 GHz", of("5g").length], ["2g", "2.4 GHz", of("2g").length], ["lan", "Cable", of("lan").length]] as [k, n, c]}<button type="button" aria-pressed={only === k} onclick={() => { only = k; who = null; }} style:--c={HUE[k]}>{n} {app.devices ? c : ""}</button>{/each}</div>
  <div class="who">
    {#if sel}<b>{deviceName(sel)}</b>{maker(sel)}<dl>{#each facts(sel) as [k, v]}<dt>{k}</dt><dd>{v}</dd>{/each}</dl>
    {:else if app.devices}<span class="soft">Point at a light on the table. The closer to the middle, the stronger the signal.</span>{/if}
  </div>
  <ul class="vlist">{#each shown as d (d.mac)}<li><details open={who === d.mac}><summary><b>{deviceName(d)}</b><span>{how(d)}</span><small>{maker(d) || d.ip}</small></summary><dl>{#each facts(d) as [k, v]}<dt>{k}</dt><dd>{v}</dd>{/each}</dl></details></li>{/each}</ul>
  <button type="button" class="more" onclick={refresh} disabled={busy}>{busy ? "Looking again" : "Look again"}</button>
</section>

<section class="glass" data-on="devices/list" aria-label="Every connected device">
  <div class="ghead"><h2>{plural(online.length, "device")} connected</h2></div>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class="tblbox scroll" tabindex="0" role="region" aria-label="Connected devices">
    <table class="tbl"><thead><tr><th>Device</th><th>By</th><th class="opt">Address</th><th class="opt num">Link speed</th><th class="num">Signal</th></tr></thead>
      <tbody>{#each online as d (d.mac)}<tr><td><b>{deviceName(d)}</b><small>{maker(d)}</small></td><td><i class="dot" style:--c={HUE[d.connection] ?? "#b9bfb6"}></i>{how(d)}</td><td class="opt">{d.ip}</td><td class="opt num">{link(d)}</td><td class="num">{#if d.radio}{@render meter(d)}<small>{dbm(d.radio.rssi)}</small>{:else}{strength(d)}{/if}</td></tr>{:else}<tr><td colspan="5">{app.devices ? "No devices connected." : error || "Loading devices."}</td></tr>{/each}</tbody>
    </table>
  </div>
</section>

<section class="pane formpane" data-on="devices/away">
  <h2>{!app.devices ? "Looking" : away.length ? `${word(away.length)} out right now` : "Everyone is home"}</h2>
  {#if away.length}
    <ul class="names scroll">{#each away as d (d.mac)}<li><b>{deviceName(d)}</b><span>{routerDuration(d.online_for)} ago</span><small>{[maker(d), `was on ${how(d)}`, d.ip].filter(Boolean).join(", ")}</small></li>{/each}</ul>
  {:else}<p class="hlead">{app.devices ? "No device the router remembers is missing." : error || ""}</p>{/if}
</section>
