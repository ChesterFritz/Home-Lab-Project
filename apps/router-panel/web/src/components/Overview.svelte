<script>
  // The front page as a set of friendly tiles: the live download in deep green, the safety
  // score, the three networks, the last speed test, the Orange Pi, Ask Claude and the busiest
  // apps. The 3D router is still here, folded away behind "Show in 3D".
  import { onMount } from "svelte";
  import { ArrowDown, ShieldCheck, Wifi, Cable, Gauge, Server, Cpu, MemoryStick, Thermometer, AlertTriangle, CircleCheck, ChevronRight, Globe, Box, Play, RefreshCw } from "@lucide/svelte";
  import { post } from "../lib/api.js";
  import { app, load, poll, toast } from "../lib/store.svelte.js";
  import { bits, deviceName, duration, ago } from "../lib/format.js";
  import Router3D from "./Router3D.svelte";
  import TrafficChart from "./TrafficChart.svelte";
  import SpeedTests from "./SpeedTests.svelte";
  import AskClaude from "./AskClaude.svelte";

  onMount(() => {
    const stops = [poll("overview", 5000), poll("devices", 20000), poll("homelab", 10000), poll("apps", 60000), poll("security", 120000)];
    if (!app.wifi) load("wifi");
    return () => stops.forEach((s) => s());
  });

  const o = $derived(app.overview);
  const last = $derived(o?.traffic?.at(-1));
  const online = $derived(o ? o.wan?.internet?.status === "Connected" : true);
  const devices = $derived(app.devices?.devices ?? []);
  const on = $derived(devices.filter((d) => d.online));

  // ── networks ──
  const nets = $derived([
    { b: "5g", tile: "tile-sky", icon: Wifi, name: app.wifi?.bands?.["5g"]?.ssid ?? "5 GHz Wi‑Fi", sub: app.wifi?.bands?.["5g"] ? `5 GHz, channel ${app.wifi.bands["5g"].channel_in_use}` : "5 GHz" },
    { b: "2g", tile: "tile-butter", icon: Wifi, name: app.wifi?.bands?.["2g"]?.ssid ?? "2.4 GHz Wi‑Fi", sub: app.wifi?.bands?.["2g"] ? `2.4 GHz, channel ${app.wifi.bands["2g"].channel_in_use}` : "2.4 GHz" },
    { b: "lan", tile: "tile-clay", icon: Cable, name: "Cable", sub: "LAN ports" },
  ]);
  const count = (b) => on.filter((d) => d.connection === b).length;
  const rate = (b) => { const r = o?.bands?.[b]; return r && r.down > 2e4 ? `${bits(r.down).value} ${bits(r.down).unit}` : ""; };
  const devWord = (n) => (n === 0 ? "nobody" : `${n} device${n === 1 ? "" : "s"}`);

  // ── safety ──
  const sec = $derived(app.security);
  const worst = $derived(sec?.checks?.find((c) => c.status === "risk") ?? sec?.checks?.find((c) => c.status === "warn"));
  const score = $derived(sec?.score ?? 0);
  const lost = $derived(sec ? 100 - score : 0);
  const R = 66, C = 2 * Math.PI * R, GAP = 3; // ring radius, length, and the gap between green and red

  // ── speed test ──
  const sp = $derived(app.speed);
  const lastTest = $derived(sp?.history?.at(-1));
  const recent = $derived(sp?.history?.slice(-24) ?? []);
  const spTop = $derived(Math.max(1, ...recent.map((r) => r.down)));
  let starting = $state(false);
  async function runTest() {
    starting = true;
    try { toast((await post("/api/speed/run")).note); await load("speed"); } catch (e) { toast(e.message, "error"); }
    starting = false;
  }
  const n0 = (v) => (v == null ? "–" : v >= 10 ? Math.round(v) : v.toFixed(1));

  // ── Orange Pi ──
  const h = $derived(app.homelab);
  const hn = $derived(h?.now);
  const hc = $derived(h?.checks);
  const running = $derived(hc?.containers?.filter((c) => c.state === "running").length ?? 0);
  const totalC = $derived(hc?.containers?.length ?? 0);
  const piChecks = $derived(hc ? [
    { label: "Ad‑blocking DNS", ok: hc.dns?.ok, text: hc.dns?.ok ? `${hc.dns.ms} ms` : "Not answering" },
    { label: "Tailscale", ok: hc.vpn_up, text: hc.vpn_up ? "Connected" : "Down" },
    { label: "Backup", ok: hc.backup && Date.now() / 1000 - hc.backup.mtime < 2 * 86400, text: hc.backup ? ago(hc.backup.mtime) : "None" },
  ] : []);
  const piBad = $derived(piChecks.filter((c) => !c.ok));

  // ── apps ──
  const apps = $derived(app.apps?.apps ?? []);
  const appMax = $derived(Math.max(1, ...apps.map((a) => a.lookups)));
  const appColour = ["bg-accent-deep", "bg-line-5g", "bg-line-2g", "bg-sky-ink", "bg-peach-ink", "bg-butter-ink"];

  // ── fiber ──
  const rx = $derived(o?.fiber?.rx_dbm);
  const rxWord = $derived(rx == null ? "" : rx < -25 ? "weak" : rx < -23 ? "low" : rx > -10 ? "too strong" : "healthy");

  let show3d = $state(false);
  let photo = $state(false);
</script>

{#snippet head(Icon, label, href = "", more = "")}
  <div class="mb-3 flex min-h-8 items-center gap-2 text-[14px] font-semibold">
    <Icon size={15} strokeWidth={2.2} aria-hidden="true" />{label}
    {#if href}<a {href} class="ml-auto flex min-h-11 items-center gap-0.5 text-[13.5px] font-semibold text-inherit no-underline opacity-80 hover:opacity-100">{more}<ChevronRight size={15} aria-hidden="true" /></a>{/if}
  </div>
{/snippet}

{#snippet row(label, value, cls = "")}
  <div class="lrow min-h-10">
    <dt class="text-[14px] text-muted">{label}</dt>
    <dd class={["ml-auto truncate text-right text-[14px]", cls]}>{value}</dd>
  </div>
{/snippet}

<div class="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-12 lg:gap-[18px]">
  <!-- the internet right now -->
  <section class="tile tile-forest relative min-w-0 overflow-hidden p-5 sm:p-6 md:col-span-2 lg:col-span-8" aria-labelledby="now-h">
    <div class="flex items-center gap-2 text-[14px] font-semibold opacity-85">
      <ArrowDown size={15} strokeWidth={2.2} aria-hidden="true" /><h2 id="now-h" class="font-sans text-[14px] font-semibold">{online ? "Downloading right now" : "The internet is down"}</h2>
      <span class="ml-auto flex items-center gap-1.5 text-[13px]"><span class={["size-2 rounded-full", online ? "bg-sage" : "bg-error"]} aria-hidden="true"></span>{online ? "Live" : "Offline"}</span>
    </div>
    <div class="mt-3 flex flex-wrap items-end gap-x-10 gap-y-2">
      <p><span class="fig text-[clamp(4rem,9vw,5.5rem)]">{bits(last?.down).value}</span><span class="ml-2 text-xl font-semibold opacity-80">{bits(last?.down).unit}</span></p>
      <p class="pb-2 opacity-85"><span class="fig text-[2rem]">{bits(last?.up).value}</span><span class="ml-1.5 font-semibold">{bits(last?.up).unit} up</span></p>
    </div>
    <TrafficChart points={o?.traffic ?? []} class="pb-0" />
  </section>

  <!-- safety -->
  <section class="tile tile-sage flex min-w-0 flex-col p-5 sm:p-6 lg:col-span-4" aria-labelledby="safe-h">
    {@render head(ShieldCheck, "Safety score", "#security", "Open")}
    <!-- the ring: green for points kept, red for points lost, the score in the middle -->
    <div class="relative mx-auto my-2 grid size-44 place-items-center" role="img" aria-label={sec ? `Safety score ${score} out of 100${lost ? `, ${lost} points lost` : ""}` : "Checking"}>
      <svg viewBox="0 0 160 160" class="absolute inset-0 size-full -rotate-90" aria-hidden="true">
        <circle cx="80" cy="80" r={R} fill="none" stroke="currentColor" stroke-opacity="0.16" stroke-width="13" />
        {#if sec}
          <circle cx="80" cy="80" r={R} fill="none" stroke="currentColor" stroke-width="13"
                  stroke-dasharray={`${Math.max(0, (score / 100) * C - (lost ? GAP : 0))} ${C}`} class="transition-[stroke-dasharray] duration-[var(--dur-long)]" />
          {#if lost}
            <circle cx="80" cy="80" r={R} fill="none" stroke-width="13" class="stroke-error transition-[stroke-dasharray] duration-[var(--dur-long)]"
                    stroke-dasharray={`${Math.max(1.5, (lost / 100) * C - GAP)} ${C}`} stroke-dashoffset={-((score / 100) * C)} />
          {/if}
        {/if}
      </svg>
      <p class="text-center" aria-hidden="true">
        <span class="fig block text-[3.5rem]">{sec ? score : "–"}</span>
        <span class="mt-1 block text-[13px] font-semibold opacity-75">{!sec ? "checking" : lost ? `${lost} point${lost === 1 ? "" : "s"} lost` : "out of 100"}</span>
      </p>
    </div>
    <a href="#security" class="mt-auto flex min-h-12 items-center gap-2.5 rounded-[14px] bg-surface px-3.5 py-2.5 text-[14.5px] font-semibold text-ink no-underline">
      {#if worst}
        <AlertTriangle size={17} class={worst.status === "risk" ? "shrink-0 text-error" : "shrink-0 text-warn"} aria-hidden="true" /><span class="truncate">{worst.title}</span>
      {:else if sec}
        <CircleCheck size={17} class="shrink-0 text-success" aria-hidden="true" />Nothing to fix
      {:else}
        <span class="text-muted">Checking…</span>
      {/if}
    </a>
  </section>

  <!-- networks -->
  <section class="card min-w-0 p-5 sm:p-6 lg:col-span-4" aria-label="Networks">
    {@render head(Wifi, "Networks", "#wifi", "Wi‑Fi")}
    <ul>
      {#each nets as n}
        {@const c = count(n.b)}
        <li class="lrow min-h-14">
          <span class={["sq", n.tile]}><n.icon size={15} aria-hidden="true" /></span>
          <span class="min-w-0"><b class="block truncate font-semibold">{n.name}</b><span class="block truncate text-[13px] text-muted">{n.sub}{rate(n.b) ? `, ${rate(n.b)}` : ""}</span></span>
          <a href="#devices" class={["ml-auto shrink-0 text-[14px] font-semibold no-underline", c ? "text-ink" : "text-muted"]}>{devWord(c)}</a>
        </li>
      {/each}
    </ul>
  </section>

  <!-- last speed test -->
  <section class="tile tile-sky flex min-w-0 flex-col p-5 sm:p-6 lg:col-span-4" aria-label="Last speed test">
    <div class="mb-3 flex min-h-8 items-center gap-2 text-[14px] font-semibold">
      <Gauge size={15} strokeWidth={2.2} aria-hidden="true" />Last speed test
      <button type="button" class="ml-auto flex min-h-11 items-center gap-1 text-[13.5px] font-semibold opacity-80 hover:opacity-100 disabled:opacity-50" onclick={runTest} disabled={starting || sp?.running}>
        {#if sp?.running}<RefreshCw size={14} class="animate-spin" aria-hidden="true" />Testing…{:else}<Play size={14} aria-hidden="true" />Run now{/if}
      </button>
    </div>
    {#if lastTest}
      <div class="flex gap-7">
        <p><span class="fig text-5xl">{n0(lastTest.down)}</span><span class="ml-1.5 font-semibold opacity-80">down</span></p>
        <p><span class="fig text-5xl">{n0(lastTest.up)}</span><span class="ml-1.5 font-semibold opacity-80">up</span></p>
      </div>
      <p class="mt-2 opacity-85">Mbps, ping {n0(lastTest.ping)} ms, {ago(lastTest.t)}</p>
      <div class="mt-auto flex h-12 items-end gap-[3px] pt-3" aria-hidden="true">
        {#each recent as r, i}
          <span class="flex-1 rounded-[3px] bg-current" style:height={`${Math.max(8, (r.down / spTop) * 100)}%`} style:opacity={i === recent.length - 1 ? 0.9 : 0.35}></span>
        {/each}
      </div>
    {:else}
      <p class="opacity-85">{sp ? "No tests yet. Press Run now, it takes about 20 seconds." : "Loading…"}</p>
    {/if}
  </section>

  <!-- the Orange Pi -->
  <section class="card min-w-0 p-5 sm:p-6 lg:col-span-4" aria-label="Orange Pi">
    {@render head(Server, "Orange Pi", "#homelab", "Homelab")}
    {#if app.homelabError && !h}
      <p class="rounded-input bg-error-wash px-3 py-2 text-sm text-error-deep">{app.homelabError}</p>
    {:else}
      {#each [{ i: Cpu, k: "Processor", v: hn?.cpu, c: "bg-accent-deep" }, { i: MemoryStick, k: "Memory", v: hn?.mem, c: "bg-line-5g" }] as m}
        <div class="flex min-h-9 items-center gap-2.5 text-[14.5px]"><m.i size={16} class="text-muted" aria-hidden="true" />{m.k}<span class="tnum ml-auto font-semibold">{m.v != null ? `${Math.round(m.v)}%` : "–"}</span></div>
        <div class="h-2 overflow-hidden rounded-full bg-paper-3" role="presentation"><span class={["block h-full origin-left rounded-full transition-transform duration-[var(--dur-long)]", m.v > 85 ? "bg-error" : m.c]} style:transform={`scaleX(${(m.v ?? 0) / 100})`}></span></div>
      {/each}
      <div class="mt-1.5 flex min-h-9 items-center gap-2.5 text-[14.5px]"><Thermometer size={16} class="text-muted" aria-hidden="true" />Temperature<span class={["tnum ml-auto font-semibold", hn?.temp > 70 && "text-error"]}>{hn ? `${Math.round(hn.temp)} °C` : "–"}</span></div>
      {#if hc}
        <p class={["mt-2 text-[14px] font-semibold", running < totalC || piBad.length ? "text-error" : "text-sage-ink"]}>
          {#if running < totalC}{totalC - running} of {totalC} apps stopped
          {:else if piBad.length}{piBad.map((c) => `${c.label}: ${c.text.toLowerCase()}`).join(", ")}
          {:else}All {totalC} apps running, DNS, Tailscale and backup fine{/if}
        </p>
      {/if}
    {/if}
  </section>

  <!-- ask -->
  <AskClaude class="min-w-0 md:col-span-2 lg:col-span-7" />

  <!-- busiest apps -->
  <section class="card min-w-0 p-5 sm:p-6 md:col-span-2 lg:col-span-5" aria-labelledby="apps-h">
    <div class="mb-2 flex items-baseline justify-between gap-3">
      <h2 id="apps-h" class="font-sans text-[14px] font-semibold">Busiest apps this hour</h2>
      <span class="kicker">by DNS lookups</span>
    </div>
    {#if app.apps && !apps.length}
      <p class="text-sm text-muted">No app traffic seen in the last hour.</p>
    {:else}
      <ol>
        {#each apps.slice(0, 6) as a, i}
          <li class="grid grid-cols-[minmax(0,7.5rem)_minmax(0,1fr)_2.75rem] items-center gap-3 py-2" title={a.devices.join(", ")}>
            <span class="truncate font-medium">{a.name}</span>
            <span class="h-2 overflow-hidden rounded-full bg-paper-3" role="presentation"><span class={["block h-full origin-left rounded-full transition-transform duration-[var(--dur-long)]", appColour[i]]} style:transform={`scaleX(${a.lookups / appMax})`}></span></span>
            <span class="tnum text-right text-[14px] text-muted">{Math.round(a.share * 100)}%</span>
          </li>
        {:else}
          {#each [0, 1, 2] as _}<li class="h-9" aria-busy="true"></li>{/each}
        {/each}
      </ol>
      <p class="mt-2 text-xs leading-relaxed text-muted">The router can’t count traffic per app, so this ranks how often home devices looked up each app’s servers. A sign of use, not megabytes.</p>
    {/if}
  </section>

  <!-- connection -->
  <section class="card min-w-0 p-5 sm:p-6 md:col-span-2 lg:col-span-12" aria-labelledby="conn-h">
    <div class="mb-1 flex flex-wrap items-center gap-2">
      <Globe size={15} strokeWidth={2.2} aria-hidden="true" /><h2 id="conn-h" class="font-sans text-[14px] font-semibold">Connection</h2>
      <button type="button" class="chip tile-clay ml-auto gap-1.5" aria-pressed={show3d} onclick={() => (show3d = !show3d)}><Box size={15} aria-hidden="true" />{show3d ? "Hide 3D router" : "Show in 3D"}</button>
    </div>
    <div class="grid gap-x-10 md:grid-cols-2">
      <dl>
        {@render row("Internet", o?.wan?.internet?.status ?? "–", online ? "font-semibold text-success" : "font-semibold text-error")}
        {@render row("Address", o?.wan?.internet?.ip ?? "–", "mono")}
        {@render row("Public address", o?.public?.ip || "–", "mono")}
        {@render row("ISP DNS", o?.wan?.internet?.dns?.join(", ") ?? "–", "mono")}
      </dl>
      <dl>
        {@render row("Fiber signal", rx != null ? `${rx} dBm, ${rxWord}` : "–", rxWord && rxWord !== "healthy" ? "font-semibold text-error" : "")}
        {@render row("Fiber up for", duration(o?.fiber?.link_seconds))}
        {@render row("Router", o?.system ? `${o.system.cpu}% busy, memory ${o.system.memory}%` : "–")}
        {@render row("Firmware", o?.system?.firmware ?? "–", "mono")}
      </dl>
    </div>
    {#if o?.wan?.cgnat}
      <p class="mt-3 text-xs leading-relaxed text-muted">Your ISP shares one public address (CGNAT), so port forwards can’t be reached from outside. Use Tailscale.</p>
    {/if}
    {#if show3d}
      <div class="mt-4 h-[26rem] overflow-hidden rounded-input bg-paper-2">
        {#if photo}
          <p class="grid h-full place-items-center px-6 text-center text-sm text-muted">This browser can’t draw 3D (WebGL is off), so the model can’t show here.</p>
        {:else}
          <Router3D {online} down={last?.down} up={last?.up} bands={o?.bands} lan={count("lan")} onfallback={() => (photo = true)} />
        {/if}
      </div>
    {/if}
  </section>
</div>

<SpeedTests />
