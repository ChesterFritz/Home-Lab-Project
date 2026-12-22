<script>
  // Two dishes on the roof: the big one is 5 GHz, the small one 2.4 GHz. Below them, everyone else's Wi-Fi.
  import { onMount } from "svelte";
  import { post } from "../../lib/api.js";
  import { app, load, toast } from "../../lib/store.svelte.js";
  import { ago } from "../../lib/format.js";
  import { plural } from "../data.js";
  import { BAND, HUE, bars, dbm, rate } from "../say.js";
  import Confirm from "../Confirm.svelte";
  import Chart from "../Chart.svelte";

  let { rail, engine } = $props();
  let form = $state({}), pw = $state({ "2g": "", "5g": "" }), confirm = $state(null), busy = $state(false);
  let side = $state("5g"), scanning = $state(false), aimed = $state(null);
  const DISH = { "5g": [.455, .3], "2g": [.7, .44] };

  onMount(() => { load("wifi", true).then(reset); load("neighbours").then((r) => { if (!r?.advice?.["5g"]?.suggest && r?.advice?.["2g"]?.suggest) side = "2g"; }); if (!app.devices) load("devices"); });
  const auto = (w) => (w.auto_channel ? 0 : w.channel);
  function reset() { for (const [b, w] of Object.entries(app.wifi?.bands ?? {})) form[b] = { channel: auto(w), width: w.width, power: w.power }; }
  const bands = $derived(["5g", "2g"].map((b) => [b, app.wifi?.bands?.[b]]));
  const dirty = (b, w) => w && form[b] && (form[b].width !== w.width || form[b].power !== w.power || form[b].channel !== auto(w));
  const on = $derived(app.devices?.devices?.filter((d) => d.online) ?? null), count = (b) => on?.filter((d) => d.connection === b).length;
  const speed = (b) => { const r = app.overview?.bands?.[b]; return r && r.down > 2e4 ? rate(r.down) : ""; };

  async function run(fn, b) {
    busy = true;
    try { const r = await fn(); toast(r.note || (r.ok ? "Saved. The router confirmed the change." : "Sent, but the router hasn't confirmed it yet."), r.ok ? "ok" : "error"); if (r.ok) engine?.burst("mast", ...DISH[b], "ping"); }
    catch (e) { toast(e.message, "error"); }
    busy = false; confirm = null;
    await load("wifi", true); reset(); load("neighbours");
  }
  const applyRadio = (b) => (confirm = { b, title: `Restart ${BAND[b]}?`, body: `Wi-Fi on ${BAND[b]} goes away for about 10 seconds. Devices on it reconnect by themselves, though some may jump to the other band.`, label: "Apply and restart", run: () => post("/api/wifi/radio", { band: b, ...form[b] }) });
  const changePassword = (b) => (confirm = { b, title: `Change the ${BAND[b]} password?`, body: `Every device on ${app.wifi.bands[b].ssid} disconnects and needs the new password. If you are using that network now, you lose this page until you reconnect.`, label: "Change password", run: async () => { const r = await post("/api/wifi/password", { band: b, password: pw[b] }); pw[b] = ""; return r; } });

  // ── neighbours ──
  const CH = { "2g": [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13], "5g": [36, 40, 44, 48, 52, 56, 60, 64, 100, 104, 108, 112, 116, 120, 124, 128, 132, 136, 140] };
  const nb = $derived(app.neighbours), a = $derived(nb?.advice?.[side]), list = $derived((nb?.networks ?? []).filter((n) => n.band === side));
  const chart = $derived.by(() => {
    const c = CH[side], v = c.map((ch) => list.filter((n) => n.channel === ch).reduce((s, n) => s + Math.max(0, (n.rssi ?? -100) + 95), 0)), step = 1000 / c.length;
    return { w: step * .72, top: Math.max(30, ...v) * 1.05, rows: c.map((ch, i) => ({ x: (i + .5) * step, v: ch === a?.channel ? [Math.max(1.2, v[i]), 0] : [0, Math.max(.8, v[i])], ch, n: list.filter((n) => n.channel === ch).length })), axis: c.map((ch, i) => [(i + .5) * step, side === "2g" || i % 3 === 0 ? String(ch) : ""]) };
  });
  const hit = $derived(aimed === null ? null : chart.rows[aimed]);
  const advice = $derived(!a ? "" : !a.overlapping ? "Nobody else is on your channel." : `${plural(a.overlapping, "network")} ${side === "2g" ? "overlap" : "share"}${a.overlapping === 1 ? "s" : ""} your channel${a.strongest != null ? `, the strongest at ${dbm(a.strongest)}` : ""}${a.strongest != null && a.strongest < -85 ? ", too faint to matter" : ""}.`);
  async function rescan() { scanning = true; await load("neighbours", true); scanning = false; engine?.sound("ping"); }
  function move() { form[side] ??= {}; form[side].channel = a.suggest; applyRadio(side); }

  $effect(() => {
    const off = bands.find(([, w]) => w && !w.enabled);
    rail["wifi/masts"] = { text: off ? `${BAND[off[0]]} is off` : app.wifi ? "Both on" : "Waiting", bad: !!off, wait: !app.wifi };
    for (const [b, w] of bands) rail[`wifi/${b}`] = { text: w ? (w.enabled ? `Channel ${w.channel_in_use ?? w.channel}` : "Off") : "Waiting", bad: !!w && !w.enabled, wait: !app.wifi };
    const better = ["5g", "2g"].find((b) => nb?.advice?.[b]?.suggest);
    rail["wifi/near"] = { text: better ? "A quieter channel" : nb ? `${nb.networks.length} nearby` : "Listening", bad: !!better, wait: !nb };
  });
</script>

<section class="pane" data-on="wifi/masts">
  <h2>{!app.wifi ? (app.error ? "Can't read the Wi-Fi" : "Warming up the masts") : bands.every(([, w]) => w?.enabled) ? "Both masts are up" : bands.some(([, w]) => w?.enabled) ? "One mast is off" : "Wi-Fi is off"}</h2>
  <p class="hlead">Two separate networks, so you pick the band. Fast and close, or slow and far.</p>
  <dl class="rows">
    {#each bands as [b, w]}<div><dt class="ink">{w?.ssid ?? BAND[b]}</dt><dd>{[on ? (count(b) ? plural(count(b), "device") : "nobody") : "", speed(b)].filter(Boolean).join(", ")}</dd></div>{/each}
    <div><dt class="ink">Cable</dt><dd>{[on ? (count("lan") ? plural(count("lan"), "device") : "nobody") : "", speed("lan")].filter(Boolean).join(", ")}</dd></div>
  </dl>
  <button type="button" class="more" data-go="devices/map">See who is on which</button>
</section>
{#each [["5g", .418, .158], ["2g", .714, .355]] as [b, u, v]}
  <div class="tag" data-on="wifi/masts" data-plate="mast" data-u={u} data-v={v}><span class={["waves", app.wifi?.bands?.[b]?.enabled === false && "mute"]} style:--c={HUE[b]} aria-hidden="true"><i></i><i></i><i></i></span></div>
{/each}
{#each [["5g", .5, .53, ""], ["2g", .7, .62, ""]] as [b, u, v, c]}
  {@const w = app.wifi?.bands?.[b]}
  <div class="tag" data-on="wifi/masts" data-plate="mast" data-u={u} data-v={v}><button type="button" class={"pin " + c} data-go={`wifi/${b}`}><span><b>{w?.ssid ?? BAND[b]}</b><small>{w ? `${BAND[b]}, ${w.enabled ? `channel ${w.channel_in_use ?? w.channel}` : "off"}` : "Waiting"}</small></span></button></div>
{/each}

{#each bands as [b, w]}
  <section class="pane formpane" data-on={`wifi/${b}`}>
    <h2>{w?.ssid ?? BAND[b]}</h2>
    {#if w && form[b]}
      <p class="hlead">{w.enabled ? "On" : "Off"}. {w.security}, Wi-Fi 6, channel {w.channel_in_use ?? w.channel}{w.auto_channel ? " picked by the router" : ""}.</p>
      <div class="form scroll">
        <div class="trio">
          <label class="fld"><span>Channel</span><select class="ctl" bind:value={form[b].channel}><option value={0}>Automatic</option>{#each w.channel_choices as ch}<option value={ch}>{ch}{b === "5g" && ch >= 52 ? " (radar shared)" : ""}</option>{/each}</select></label>
          <label class="fld"><span>Power</span><select class="ctl" bind:value={form[b].power}>{#each w.power_choices as p}<option value={p}>{p}%</option>{/each}</select></label>
          <label class="fld full"><span>Width</span><select class="ctl" bind:value={form[b].width}>{#each w.width_choices as c}<option value={c.value}>{c.label}</option>{/each}</select></label>
        </div>
        <div class="acts tight"><button type="button" class="hbtn main" disabled={!dirty(b, w) || busy} onclick={() => applyRadio(b)}>Apply</button>{#if dirty(b, w)}<button type="button" class="hbtn" onclick={reset}>Put it back</button>{/if}</div>
        <div class="sw"><div><b>WPS pairing</b><small>Lets a device join by pressing the router's button. Safer off.</small></div><button type="button" role="switch" class="tog" aria-checked={w.wps} aria-label={`WPS on ${BAND[b]}`} disabled={busy} onclick={() => run(() => post("/api/wifi/wps", { band: b, enabled: !w.wps }), b)}><i></i><span>{w.wps ? "On" : "Off"}</span></button></div>
        <form class="fld" onsubmit={(e) => { e.preventDefault(); changePassword(b); }}>
          <label for={`pw-${b}`}>New Wi-Fi password</label>
          <div class="line"><input id={`pw-${b}`} class="ctl" type="text" autocomplete="off" spellcheck="false" minlength="8" maxlength="63" placeholder="8 to 63 characters" bind:value={pw[b]} /><button type="submit" class="hbtn" disabled={pw[b].length < 8 || busy}>Change</button></div>
        </form>
      </div>
    {:else}<p class="hlead">{app.error || "Reading the settings from the router."}</p>{/if}
  </section>
{/each}

<section class="pane formpane" data-on="wifi/near">
  <h2>The neighbours</h2>
  <div class="seg filt">{#each ["5g", "2g"] as b}<button type="button" aria-pressed={side === b} onclick={() => { side = b; aimed = null; }}>{BAND[b]}</button>{/each}<button type="button" onclick={rescan} disabled={scanning}>{scanning ? "Listening" : "Scan again"}</button></div>
  {#if nb && a}
    <p class="hlead">{advice} {a.suggest ? "" : a.overlapping ? "No other channel is clearly better." : ""}</p>
    {#if a.suggest}<div class="acts tight"><button type="button" class="hbtn main" disabled={busy} onclick={move}>Move to channel {a.suggest}</button></div>{#if a.suggest_dfs}<p class="quiet small">Shared with weather radar. The router may move off it if radar is detected.</p>{/if}{/if}
    <div class="mini"><Chart rows={chart.rows} kind="bars" width={chart.w} top={chart.top} axis={chart.axis} drawKey={side} label={`How crowded each ${BAND[side]} channel is.`} onaim={(i) => (aimed = i)} /></div>
    <p class="quiet small">{hit ? `Channel ${hit.ch}: ${plural(hit.n, "network")}${hit.ch === a.channel ? ", and yours" : ""}.` : `How crowded each channel is. Yours, ${a.channel}, is the amber one.`}</p>
    <ul class="names scroll">{#each list as n (n.bssid)}<li><b class={n.ssid ? "" : "soft"}>{n.ssid || "Hidden name"}</b><span class="sigv"><span class="sig" aria-hidden="true">{#each [1, 2, 3, 4] as k}<i class={k <= bars(n.rssi + 8) ? "lit" : ""} style:height={`${k * 25}%`}></i>{/each}</span>{dbm(n.rssi)}</span><small>Channel {n.channel}, {n.security}</small></li>{:else}<li class="soft">No other networks heard on {BAND[side]}.</li>{/each}</ul>
    {#if nb.time}<p class="quiet small">Heard by the router {ago(nb.time)}.</p>{/if}
  {:else}<p class="hlead">{app.error || "Listening for other networks."}</p>{/if}
</section>

<Confirm ask={confirm} {busy} onyes={() => run(confirm.run, confirm.b)} onno={() => (confirm = null)} />
