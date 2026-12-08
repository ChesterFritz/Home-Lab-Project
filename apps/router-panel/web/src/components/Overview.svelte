<script>
  // The front page: a live ticker, the download figure beside the router in 3D, the red traffic
  // line, one column per line (5 GHz, 2.4 GHz, cable), then the facts row and the details.
  import { onMount } from "svelte";
  import { app, poll } from "../lib/store.svelte.js";
  import { bits, band, bandName, deviceName, duration, ago } from "../lib/format.js";
  import Router3D from "./Router3D.svelte";
  import TrafficChart from "./TrafficChart.svelte";
  import SpeedTests from "./SpeedTests.svelte";

  onMount(() => {
    const stops = [poll("overview", 5000), poll("devices", 20000), poll("homelab", 10000), poll("apps", 60000)];
    return () => stops.forEach((s) => s());
  });

  const o = $derived(app.overview);
  const last = $derived(o?.traffic?.at(-1));
  const online = $derived(o ? o.wan?.internet?.status === "Connected" : true);
  const bands = $derived(o?.bands);
  const devices = $derived(app.devices?.devices ?? []);
  let photo = $state(false); // true only when WebGL is unavailable

  // ── the lines ──
  const order = ["5g", "2g", "lan"];
  const on = $derived(devices.filter((d) => d.online));
  const byBand = $derived(Object.fromEntries(order.map((b) => [b, on.filter((d) => d.connection === b)])));
  const sum = (b) => (bands?.[b]?.down ?? 0) + (bands?.[b]?.up ?? 0);
  const total = $derived(bands ? order.reduce((s, b) => s + sum(b), 0) : 0);
  const share = (b) => (total ? Math.round((sum(b) / total) * 100) : 0);
  const busiest = $derived(bands && total > 2e4 ? [...order].sort((a, b) => sum(b) - sum(a))[0] : null);
  const who = (devs) => (devs.length === 0 ? "nobody on it" : devs.map(deviceName).join(", "));
  const fmt = (v) => { if (v == null) return "–"; const b = bits(v); return `${b.value} ${b.unit}`; };

  // ── fiber ──
  const rx = $derived(o?.fiber?.rx_dbm);
  const rxWord = $derived(rx == null ? "" : rx < -25 ? "weak" : rx < -23 ? "low" : rx > -10 ? "too strong" : "healthy");

  // ── homelab ──
  const h = $derived(app.homelab);
  const hn = $derived(h?.now);
  const hc = $derived(h?.checks);
  const running = $derived(hc?.containers?.filter((c) => c.state === "running").length ?? 0);
  const totalC = $derived(hc?.containers?.length ?? 0);

  // ── top apps ──
  const apps = $derived(app.apps?.apps ?? []);
  const topApp = $derived(apps[0]);
  const appMax = $derived(Math.max(1, ...apps.map((a) => a.lookups)));

  const facts = $derived([
    { k: "Fiber signal", v: rx != null ? `${rx} dBm` : "–", n: rxWord ? `${rxWord}, inside −23 to −10` : "", bad: rxWord && rxWord !== "healthy" },
    { k: "Router", v: o?.system ? `${o.system.cpu}% busy` : "–", n: o?.system ? `memory ${o.system.memory}%, up ${duration(o.system.uptime)}` : "" },
    { k: "Homelab", v: hc ? `${running} of ${totalC} apps` : "–", n: hn ? `${Math.round(hn.temp)} °C, ${hn.watts?.toFixed(1)} W` : "", bad: hc && running < totalC, href: "#homelab" },
    { k: "Top app, last hour", v: topApp?.name ?? "–", n: apps.length > 1 ? `then ${apps.slice(1, 3).map((a) => a.name).join(", ")}` : app.apps ? "nothing to rank yet" : "" },
  ]);

  // ── the ticker: who is on each line, then the headline numbers ──
  const tick = $derived([
    ...order.flatMap((b) => byBand[b].map((d) => ({ b: deviceName(d), t: `on ${bandName[b]}` }))),
    ...(rx != null ? [{ t: "Fiber", b: `${rx} dBm` }] : []),
    ...(o?.system ? [{ t: "Router", b: `${o.system.cpu}%`, after: "busy" }] : []),
    ...(hn ? [{ t: "Homelab", b: `${Math.round(hn.temp)} °C` }] : []),
    ...(topApp ? [{ t: "Top app", b: topApp.name }] : []),
  ]);

  const checks = $derived(hc ? [
    { label: "Ad‑blocking DNS", ok: hc.dns?.ok, text: hc.dns?.ok ? `${hc.dns.ms} ms` : "Not answering" },
    { label: "Tailscale", ok: hc.vpn_up, text: hc.vpn_up ? "Connected" : "Down" },
    { label: "Backup", ok: hc.backup && Date.now() / 1000 - hc.backup.mtime < 2 * 86400, text: hc.backup ? ago(hc.backup.mtime) : "None" },
  ] : []);
</script>

{#snippet tickItems(hidden)}
  <span class="flex shrink-0 items-center" aria-hidden={hidden}>
    {#each tick as it}
      <span class="whitespace-pre">{it.t.startsWith("on") ? "" : `${it.t} `}<b class="font-medium text-ink">{it.b}</b>{it.t.startsWith("on") ? ` ${it.t}` : ""}{it.after ? ` ${it.after}` : ""}</span>
      <span class="mx-3.5 text-rule-2" aria-hidden="true">/</span>
    {/each}
  </span>
{/snippet}

{#snippet row(label, value, cls = "")}
  <div class="flex min-h-10 items-center justify-between gap-4 border-t border-rule first:border-t-0">
    <dt class="whitespace-nowrap text-sm text-muted">{label}</dt>
    <dd class={["truncate text-right text-sm", cls]}>{value}</dd>
  </div>
{/snippet}

<!-- the live ticker -->
<div class="ticker mono flex items-center overflow-hidden border-y border-rule py-2.5 text-[13px] text-ink-2" role="marquee" aria-label="Live">
  <span class="relative z-10 mr-3.5 shrink-0 rounded bg-live px-2 text-live-ink">Live</span>
  <div class="min-w-0 flex-1 overflow-hidden [mask-image:linear-gradient(90deg,transparent,var(--color-ink)_2%,var(--color-ink)_96%,transparent)]">
    {#if tick.length}
      <div class="crawl flex w-max">{@render tickItems(false)}{@render tickItems(true)}</div>
    {:else}
      <span class="text-muted">Reading the router…</span>
    {/if}
  </div>
</div>

<!-- the lead: the download figure and the router -->
<section class="grid border-b border-rule lg:min-h-[28rem] lg:grid-cols-2 lg:items-center" aria-label="Internet right now">
  <div class="py-7 lg:py-10">
    <p class="text-lg font-medium sm:text-xl">
      {#if online}Downloading right now, <span class="text-accent">live</span> from the fiber port{:else}<span class="text-error">The internet is down.</span> The LOS light is red{/if}
    </p>
    <div class="fig mt-3 flex items-baseline text-[clamp(7rem,22vw,20rem)]">
      {bits(last?.down).value}<span class="ml-3 text-[clamp(2rem,4.6vw,4.25rem)] tracking-tight [font-stretch:100%]">{bits(last?.down).unit}</span>
    </div>
    <div class="mt-5 flex max-w-lg items-baseline gap-4 border-t border-rule pt-4">
      <span class="text-muted">Uploading</span>
      <span class="fig text-7xl">{bits(last?.up).value}</span>
      <span class="text-xl text-muted">{bits(last?.up).unit}</span>
    </div>
  </div>
  <div class="relative -mx-4 min-h-[22rem] sm:mx-0 lg:h-full lg:min-h-[28rem]">
    {#if photo}
      <figure class="absolute inset-0 m-0" data-slot>
        <img src="hero.jpg" alt="Server racks with rows of status lights" width="1920" height="1280" style="object-position: 40% 50%" />
      </figure>
    {:else}
      <Router3D {online} down={last?.down} up={last?.up} {bands} lan={byBand.lan.length} onfallback={() => (photo = true)} />
    {/if}
  </div>
</section>

<!-- the red line -->
<TrafficChart points={o?.traffic ?? []} />

<!-- one column per line -->
<ul class="grid border-y border-rule sm:grid-cols-3" aria-label="Traffic by line">
  {#each order as b}
    {@const r = bands?.[b]}
    {@const devs = byBand[b]}
    <li class={["min-w-0 border-rule py-5 not-first:border-t sm:py-6 sm:pr-6 sm:not-first:border-l sm:not-first:border-t-0 sm:not-first:pl-6", !devs.length && "opacity-60"]}>
      <div class="flex items-center gap-2.5 font-semibold">
        <span class={["size-2.5 rounded-full", band[b].bg]}></span>{bandName[b]}
        {#if b === busiest}<span class="kicker text-accent">busiest</span>{/if}
        <span class="mono ml-auto text-sm text-muted">{bands ? `${share(b)}%` : "–"}</span>
      </div>
      <div class="fig mt-3 text-[5.5rem]">{r ? bits(r.down).value : "–"}<span class="ml-2 text-2xl tracking-normal [font-stretch:100%]">{r ? bits(r.down).unit : ""}</span></div>
      <div class="mt-4 h-1 overflow-hidden rounded-full bg-paper-3" role="presentation">
        <span class={["block h-full origin-left rounded-full transition-transform duration-[var(--dur-long)]", band[b].bg]} style:transform={`scaleX(${Math.max(share(b), 2) / 100})`}></span>
      </div>
      <p class="mt-3 text-sm leading-relaxed text-muted">up {r ? fmt(r.up) : "–"}, {who(devs)}</p>
    </li>
  {/each}
</ul>
{#if !bands}<p class="kicker py-2">Measuring traffic per line, about 30 seconds…</p>{/if}

<!-- the facts row -->
<div class="grid grid-cols-2 border-b border-rule pt-1 lg:grid-cols-4" style="border-top: 3px solid var(--color-ink)">
  {#each facts as f, i}
    <svelte:element this={f.href ? "a" : "div"} href={f.href}
      class={["min-w-0 py-4 pr-4 no-underline sm:pr-6", i % 2 && "border-l border-rule pl-4 sm:pl-6", i >= 2 && "border-t border-rule lg:border-t-0", i === 2 && "lg:border-l lg:pl-6", f.href && "group"]}>
      <span class="kicker block">{f.k}</span>
      <b class={["fig mt-2 block truncate text-[clamp(2.25rem,4vw,2.9rem)] group-hover:underline group-hover:decoration-2 group-hover:underline-offset-4", f.bad && "text-error"]}>{f.v}</b>
      <span class="mt-1.5 block truncate text-sm text-muted">{f.n}</span>
    </svelte:element>
  {/each}
</div>

<!-- the details -->
<div class="grid gap-x-12 lg:grid-cols-12">
  <section class="pt-6 lg:col-span-5" aria-labelledby="apps-h">
    <div class="flex items-baseline justify-between gap-3">
      <h2 id="apps-h" class="text-xl font-bold">Top apps</h2>
      <span class="kicker">last hour, by DNS lookups</span>
    </div>
    {#if app.apps && !apps.length}
      <p class="mt-3 text-sm text-muted">No app traffic seen in the last hour.</p>
    {:else}
      <ol class="mt-3">
        {#each apps.slice(0, 6) as a, i}
          <li class="grid grid-cols-[1.5rem_minmax(0,1fr)_auto] items-center gap-x-3 border-t border-rule py-2.5 first:border-t-0">
            <span class="fig text-2xl text-muted">{i + 1}</span>
            <span class="min-w-0">
              <span class="block truncate font-semibold">{a.name}</span>
              <span class="block truncate text-xs text-muted">{a.devices.join(", ")}</span>
            </span>
            <span class="mono w-24 text-right text-sm">{Math.round(a.share * 100)}%</span>
            <span class="col-start-2 col-end-4 mt-1.5 h-0.5 overflow-hidden rounded-full bg-paper-3" role="presentation">
              <span class="block h-full origin-left bg-accent transition-transform duration-[var(--dur-long)]" style:transform={`scaleX(${a.lookups / appMax})`}></span>
            </span>
          </li>
        {:else}
          {#each [0, 1, 2] as _}<li class="h-14 border-t border-rule first:border-t-0" aria-busy="true"></li>{/each}
        {/each}
      </ol>
      <p class="mt-3 max-w-[52ch] text-xs leading-relaxed text-muted">The router can’t count traffic per app, so this ranks apps by how often home devices looked up their servers through the ad‑blocking DNS. A sign of use, not megabytes. Background system lookups (Apple, Google, Windows) are left out.</p>
    {/if}
  </section>

  <section class="pt-6 lg:col-span-4" aria-labelledby="conn-h">
    <h2 id="conn-h" class="text-xl font-bold">Connection</h2>
    <dl class="mt-3">
      {@render row("Internet", o?.wan?.internet?.status ?? "–", online ? "text-success" : "text-error")}
      {@render row("Address", o?.wan?.internet?.ip ?? "–", "mono")}
      {@render row("ISP DNS", o?.wan?.internet?.dns?.join(", ") ?? "–", "mono")}
      {@render row("Fiber up for", duration(o?.fiber?.link_seconds), "mono")}
      {@render row("Laser", o?.fiber ? `${o.fiber.tx_dbm} dBm, ${o.fiber.temperature_c} °C` : "–", "mono")}
      {@render row("Router firmware", o?.system?.firmware ?? "–", "mono")}
    </dl>
    {#if o?.wan?.cgnat}
      <p class="mt-3 text-xs leading-relaxed text-muted">Your ISP shares one public address (CGNAT), so port forwards can’t be reached from outside. Use Tailscale.</p>
    {/if}
  </section>

  <section class="pt-6 lg:col-span-3" aria-labelledby="lab-h">
    <div class="flex items-baseline justify-between gap-3">
      <h2 id="lab-h" class="text-xl font-bold">Homelab</h2>
      <a href="#homelab" class="flex min-h-11 items-center text-sm font-medium text-accent hover:underline hover:underline-offset-4">Open homelab</a>
    </div>
    {#if app.homelabError && !h}
      <p class="mt-2 rounded-input bg-error-wash px-3 py-2 text-sm text-error-deep">{app.homelabError}</p>
    {:else}
      <dl class="mt-1">
        {@render row("Processor", hn ? `${Math.round(hn.cpu)}%` : "–", "mono")}
        {@render row("Memory", hn ? `${Math.round(hn.mem)}%` : "–", "mono")}
        {#each checks as c}
          {@render row(c.label, c.text, c.ok ? "mono" : "mono font-medium text-error")}
        {/each}
      </dl>
    {/if}
  </section>
</div>

<SpeedTests />

{#if photo}
  <p class="kicker mt-6">Photograph: <a href="https://commons.wikimedia.org/wiki/File:NOIRLab_HQ_Server_Racks_(6V6A0395-CC).jpg" target="_blank" rel="noopener" class="underline">NOIRLab/NSF/AURA/T. Slovinský</a>, CC BY 4.0.</p>
{/if}
