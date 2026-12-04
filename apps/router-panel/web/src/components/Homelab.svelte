<script>
  import { onMount } from "svelte";
  import { ExternalLink } from "@lucide/svelte";
  import { get } from "../lib/api.js";
  import { app, poll } from "../lib/store.svelte.js";
  import { bits, bytes, duration, ago } from "../lib/format.js";
  import Card from "./Card.svelte";
  import Meter from "./Meter.svelte";
  import Spark from "./Spark.svelte";

  const ranges = [["15m", "15 min"], ["1h", "1 hour"], ["6h", "6 hours"], ["24h", "24 hours"]];
  let range = $state("15m");
  let hist = $state(null);

  async function loadHistory() {
    try { hist = await get(`/api/homelab/history?range=${range}`); } catch { /* shown via state error */ }
  }

  onMount(() => {
    const stop = poll("homelab", 5000);
    const t = setInterval(() => !document.hidden && loadHistory(), 30000);
    return () => { stop(); clearInterval(t); };
  });
  $effect(() => { range; loadHistory(); });

  const h = $derived(app.homelab);
  const info = $derived(h?.info);
  const n = $derived(h?.now);
  const c = $derived(h?.checks);
  const host = location.hostname;
  const sevWord = { critical: "Critical", serious: "Serious", warning: "Warning", info: "Info" };

  const checkRows = $derived(c ? [
    { label: "Internet", ok: c.internet?.ok, text: c.internet?.ok ? `${c.internet.ms} ms` : "Unreachable" },
    { label: "DNS (AdGuard)", ok: c.dns?.ok, text: c.dns?.ok ? `${c.dns.ms} ms` : "Not answering" },
    { label: "Tailscale", ok: c.vpn_up, text: c.vpn_up ? "Connected" : "Down" },
    { label: "Last backup", ok: c.backup && Date.now() / 1000 - c.backup.mtime < 2 * 86400,
      text: c.backup ? `${ago(c.backup.mtime)}, ${bytes(c.backup.size)}` : "None found" },
    { label: "System services", ok: !c.failed_units?.length,
      text: c.failed_units?.length ? `${c.failed_units.length} failed` : "All running" },
  ] : []);

  const charts = $derived(hist ? [
    { label: "Processor", values: hist.cpu, max: 100, now: n ? `${Math.round(n.cpu)}%` : "–" },
    { label: "Temperature", values: hist.temp, max: 85, now: n ? `${n.temp.toFixed(1)} °C` : "–" },
    { label: "Memory", values: hist.mem, max: 100, now: n ? `${Math.round(n.mem)}%` : "–" },
    { label: "Network in", values: hist.rx, max: null, now: n ? `${bits(n.rx * 8).value} ${bits(n.rx * 8).unit}` : "–" },
  ] : []);
  const net = (v) => { const b = bits(v * 8); return `${b.value} ${b.unit}`; };
</script>

{#if app.homelabError && !h}
  <div role="alert" class="rounded-card border border-rule bg-error-wash p-5 text-sm text-error-deep">
    <h2 class="text-lg">Can’t reach the homelab monitor</h2>
    <p class="mt-1">{app.homelabError}</p>
  </div>
{:else if !h}
  <div class="grid gap-5 lg:grid-cols-3" aria-busy="true">
    {#each [0, 1, 2] as i}<div class={["h-56 rounded-card border border-rule bg-paper-2", i === 0 && "lg:col-span-2"]}></div>{/each}
  </div>
{:else}
<div class="grid gap-5 lg:gap-6">
  {#if h.alerts?.length}
    <div role="alert" class="border border-rule bg-error-wash text-error-deep">
      {#each h.alerts as a}
        <div class="flex items-baseline gap-3 border-b border-ink px-4 py-3 text-sm last:border-b-0">
          <span class="font-semibold">{sevWord[a.severity] ?? "Alert"}</span>
          <span class="font-medium">{a.title}</span>
          {#if a.detail}<span class="ml-auto text-right">{a.detail}</span>{/if}
        </div>
      {/each}
    </div>
  {/if}

  <div class="grid gap-5 lg:grid-cols-3 lg:gap-6">
    <Card title={info?.hostname ?? "Orange Pi"} class="lg:col-span-2">
      {#snippet action()}
        {#if n?.watts != null}<span class="text-sm text-muted">{info?.power_estimated ? "About " : ""}<strong class="font-semibold text-ink">{n.watts.toFixed(1)} W</strong></span>{/if}
      {/snippet}
      <div class="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-4">
        <Meter label="Processor" value={n ? Math.round(n.cpu) : null} hint={n ? `${n.cpu_mhz} MHz` : ""} />
        <Meter label="Temperature" value={n ? Math.round(n.temp) : null} unit="°C" max={85} warn={n?.temp >= 60} />
        <Meter label="Memory" value={n ? Math.round(n.mem) : null} hint={n ? bytes(n.mem_used) : ""} />
        <Meter label="Storage" value={c?.disk ? Math.round(c.disk.pct) : null} hint={c?.disk ? `${bytes(c.disk.total - c.disk.used)} free` : ""} />
      </div>
      {#if n?.cores?.length}
        <div class="mt-5 flex items-center gap-3">
          <span class="w-14 shrink-0 text-xs text-muted">Cores</span>
          <div class="grid flex-1 grid-cols-4 gap-2">
            {#each n.cores as v, i}
              <div class="h-1.5 overflow-hidden rounded-full bg-paper-3" title={`Core ${i + 1}: ${v}%`}>
                <div class="h-full origin-left rounded-full bg-accent" style:transform={`scaleX(${v / 100})`}></div>
              </div>
            {/each}
          </div>
        </div>
      {/if}
      <dl class="mt-5 grid grid-cols-2 gap-x-6 gap-y-3 border-t border-rule pt-4 text-sm sm:grid-cols-4">
        <div><dt class="text-xs text-muted">Up for</dt><dd class="mt-0.5 font-semibold">{duration(c?.uptime)}</dd></div>
        <div><dt class="text-xs text-muted">Load</dt><dd class="mt-0.5 font-semibold">{c?.load?.map((l) => l.toFixed(2)).join(" ") ?? "–"}</dd></div>
        <div><dt class="text-xs text-muted">Network</dt><dd class="mt-0.5 font-semibold">{n ? `↓${net(n.rx)} ↑${net(n.tx)}` : "–"}</dd></div>
        <div><dt class="text-xs text-muted">Link</dt><dd class="mt-0.5 font-semibold">{c?.link_mbps ? `${c.link_mbps} Mbps cable` : "–"}</dd></div>
      </dl>
    </Card>

    <Card title="Apps" body="!p-0">
      <ul>
        {#each info?.links ?? [] as l, i}
          {@const s = c?.links?.find((x) => x.i === i)}
          <li class="border-b border-rule last:border-b-0">
            <a href={l.url.replace("{host}", host)} target="_blank" rel="noopener"
               class="group flex min-h-16 items-center gap-3 px-4 py-2 text-ink no-underline transition-colors duration-[var(--dur-micro)] hover:bg-paper-2 sm:px-5">
              <span class="min-w-0 flex-1">
                <span class="block truncate font-semibold underline-offset-4 group-hover:underline">{l.name}</span>
                <span class="block truncate text-xs text-muted">{l.desc}</span>
              </span>
              {#if s?.up === true}
                <span class="text-sm font-semibold">{s.ms} ms</span>
              {:else if s?.up === false}
                <span class="text-sm font-medium text-error">Down</span>
              {/if}
              <ExternalLink size={15} class="shrink-0 text-muted" aria-label="Opens in a new tab" />
            </a>
          </li>
        {/each}
      </ul>
    </Card>
  </div>

  <Card title="History">
    {#snippet action()}
      <div class="cells" role="group" aria-label="Time range">
        {#each ranges as [id, label]}
          <button type="button" class="cell" aria-pressed={range === id} aria-label={label} onclick={() => (range = id)}>{id}</button>
        {/each}
      </div>
    {/snippet}
    <div class="grid gap-x-6 gap-y-6 sm:grid-cols-2 lg:grid-cols-4">
      {#each charts as ch}
        <figure class="min-w-0">
          <figcaption class="flex items-baseline justify-between gap-2">
            <span class="text-sm font-medium text-muted">{ch.label}</span>
            <span class="text-sm font-semibold">{ch.now}</span>
          </figcaption>
          <div class="mt-2 overflow-hidden rounded-input border border-rule bg-paper-2 pt-2">
            <Spark values={ch.values} max={ch.max} height={64} label={`${ch.label} over the last ${range}`} />
          </div>
        </figure>
      {:else}
        {#each [0, 1, 2, 3] as _}<div class="h-24 rounded-card border border-rule bg-paper-2" aria-busy="true"></div>{/each}
      {/each}
    </div>
  </Card>

  <div class="grid gap-5 md:grid-cols-2 lg:grid-cols-3 lg:gap-6">
    <Card title="Containers" body="!p-0">
      {#if c?.docker_error}<p class="bg-error-wash px-4 py-2 text-sm text-error-deep">{c.docker_error}</p>{/if}
      <ul>
        {#each c?.containers ?? [] as ct}
          {@const ok = ct.state === "running" && ct.health !== "unhealthy"}
          <li class={["flex min-h-14 items-center gap-3 border-b border-rule px-4 last:border-b-0 sm:px-5", !ok && "bg-error-wash text-error-deep"]}>
            <div class="min-w-0 flex-1">
              <div class="truncate font-semibold">{ct.name}</div>
              <div class={["truncate text-xs", ok && "text-muted"]}>{ct.status}</div>
            </div>
            <span class="text-sm font-medium">{ok ? (ct.health === "healthy" ? "Healthy" : "Running") : ct.state === "running" ? "Unhealthy" : "Stopped"}</span>
          </li>
        {:else}
          <li class="px-4 py-4 text-sm text-muted sm:px-5">No containers.</li>
        {/each}
      </ul>
    </Card>

    <Card title="Checks" body="!p-0">
      <dl>
        {#each checkRows as r}
          <div class={["flex min-h-12 items-center justify-between gap-3 border-b border-rule px-4 last:border-b-0 sm:px-5", !r.ok && "bg-error-wash text-error-deep"]}>
            <dt class="text-sm font-medium">{r.label}</dt>
            <dd class={["truncate text-right text-sm", r.ok ? "text-muted" : "font-semibold"]}>{r.text}</dd>
          </div>
        {/each}
      </dl>
    </Card>

    <Card title="Recent activity" class="md:col-span-2 lg:col-span-1" body="!p-0">
      <ol>
        {#each (h.events ?? []).slice(0, 6) as e}
          <li class="flex min-h-14 items-start gap-3 border-b border-rule px-4 py-2.5 last:border-b-0 sm:px-5">
            <div class="min-w-0 flex-1">
              <div class="truncate text-sm font-semibold">{e.title}</div>
              {#if e.detail}<div class="truncate text-xs text-muted">{e.detail}</div>{/if}
            </div>
            <time class="shrink-0 text-xs text-muted" datetime={new Date(e.t * 1000).toISOString()}>{ago(e.t)}</time>
          </li>
        {:else}
          <li class="px-4 py-4 text-sm text-muted sm:px-5">Nothing recent.</li>
        {/each}
      </ol>
    </Card>
  </div>

  {#if info}
    <dl class="flex flex-wrap gap-x-6 gap-y-1 text-xs text-muted">
      <div class="flex gap-1.5"><dt>Board</dt><dd class="text-ink-2">{info.model}</dd></div>
      <div class="flex gap-1.5"><dt>System</dt><dd class="text-ink-2">{info.os}</dd></div>
      <div class="flex gap-1.5"><dt>Kernel</dt><dd class="text-ink-2">{info.kernel}</dd></div>
      <div class="flex gap-1.5"><dt>CPU</dt><dd class="text-ink-2">{info.cores} cores up to {info.cpu_max_mhz} MHz</dd></div>
    </dl>
  {/if}
</div>
{/if}
